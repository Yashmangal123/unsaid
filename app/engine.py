"""Turns proposed points into the review: statuses, guess count, packs, questions and brief."""
import re
from math import prod

from .decision_map import CORE_IDS, DECISIONS, PACK_OF, PACKS, ask_order, get_question
from .proof import check, hedge, sentences, vague_word

MAX_QUESTIONS = 5  # the client gets the five most urgent questions; the brief lists the rest


def assess(text: str, proposals: list[dict], struck=(), answers=None, guesses=None, closed_packs=(), ask=()) -> dict:
    answers, guesses = answers or {}, {k: v.strip() for k, v in (guesses or {}).items() if v.strip()}
    visible = _cross_out(text, struck)
    points, dropped = check(proposals, visible)
    points.sort(key=lambda p: p["start"])

    replied = {d: _read_answer(d, a) for d, a in answers.items() if d in DECISIONS}
    replied = {d: r for d, r in replied.items() if r}

    kinds = {p["kind"] for p in points if p["decision"] == "features" and p["status"] == "Confirmed" and p["kind"]}
    opened_by_reply = {pack for r in replied.values() if r["status"] == "Confirmed" for pack in r["opens"]}

    packs, active = [], list(CORE_IDS)
    for pack in PACKS:
        triggers = [p["quote"] for p in points if p["status"] == "Confirmed"
                    and p["decision"] == "features" and p["kind"] in pack["kinds"]]
        relevant = pack["id"] == "launch" or bool(triggers) or pack["id"] in opened_by_reply
        is_open = relevant and pack["id"] not in closed_packs
        because = (f"“{triggers[0]}”" if triggers else "the client's reply" if pack["id"] in opened_by_reply
                   else "every project" if pack["id"] == "launch" else None)
        ids = [d["id"] for d in pack["decisions"]]
        packs.append({"id": pack["id"], "name": pack["name"], "open": is_open, "relevant": relevant,
                      "because": because, "opens_when": pack["opens_when"], "decisions": ids})
        if is_open:
            active += ids

    decisions = [_decide(d, points, replied.get(d), guesses.get(d), kinds) for d in active]
    unsettled = [d for d in decisions if d["status"] != "Confirmed"]
    chosen = [d for d in unsettled if d["id"] in ask]
    questions = _questions(chosen or unsettled)
    core = [d for d in decisions if d["pack"] is None]

    return {
        "points": points,
        "dropped": dropped,
        "decisions": decisions,
        "packs": packs,
        "guess_count": sum(d["status"] != "Confirmed" for d in core),
        "followup_count": sum(d["status"] != "Confirmed" for d in decisions if d["pack"]),
        "fits": _projects_that_fit(core),
        "builders": _two_builders(core),
        "questions": questions,
        "client_message": _message(questions, len(chosen or unsettled) - len(questions)),
        "checklist": _checklist(points, replied, guesses),
        "brief": _brief(decisions),
        "unread": _unread(visible, points, dropped),
    }


def _cross_out(text: str, struck) -> str:
    """Blank out crossed-out ranges, keeping every other character in place."""
    chars = list(text)
    for start, end in struck:
        for i in range(max(0, start), min(len(chars), end)):
            chars[i] = "\x00"
    return "".join(chars)


def _decide(decision_id: str, points: list[dict], reply: dict | None, guess: str | None, kinds: set) -> dict:
    mine = [p for p in points if p["decision"] == decision_id]
    out = {"id": decision_id, "label": DECISIONS[decision_id]["label"], "pack": PACK_OF.get(decision_id),
           "stake": DECISIONS[decision_id]["stake"], "status": "Missing", "value": None,
           "proof": [], "source": None, "reason": None, "guess": guess,
           "why": DECISIONS[decision_id]["why"], "ask": _question_for(decision_id, kinds), "order": ask_order(decision_id)}
    if reply:
        out.update(status=reply["status"], value=reply["value"], proof=[reply["proof"]], source=reply["source"], reason=reply["reason"])
    elif mine:
        unclear = [p for p in mine if p["status"] == "Unclear"]
        out.update(status="Unclear" if unclear else "Confirmed",
                   value=", ".join(dict.fromkeys(p["value"] for p in mine)),
                   proof=list(dict.fromkeys(p["quote"] for p in mine)), source="request",
                   reason=unclear[0]["reason"] if unclear else None)
    if guess and out["status"] == "Confirmed":
        out.update(status="Unclear", reason="You changed this. The client has not agreed to your version.")
    return out


def _read_answer(decision_id: str, answer: dict) -> dict | None:
    question = get_question(answer["key"])
    if not question or question["decision"] != decision_id:
        return None
    detail = (answer.get("detail") or "").strip()
    option = next((o for o in question["options"] if o["letter"] == answer["letter"]), None)
    if option is None:
        if answer["letter"] or not detail:
            return None
        option = {"said": "", "replace": True}  # an answer in the client's own words
    value = detail if detail and option["replace"] else f"{option['said']}: {detail}" if detail else option["said"]
    status, reason = "Confirmed", None
    if option.get("open"):
        status, reason = "Unclear", "The client has not decided yet."
    elif option.get("detail") and not detail:
        status, reason = "Unclear", "The client chose this but left out the detail."
    elif detail and (word := vague_word(decision_id, detail) or hedge(detail)):
        status, reason = "Unclear", f"“{word}” in the answer is too vague to build from."
    return {"status": status, "value": value, "reason": reason, "opens": option.get("opens", []),
            "source": "told" if answer.get("told") else "reply",
            "proof": ": ".join(x for x in (answer["letter"], detail) if x)}


def _question_for(decision_id: str, kinds: set) -> dict:
    variant = next((k for k in DECISIONS[decision_id].get("variants", {}) if k in kinds), None)
    return get_question(f"{decision_id}:{variant}" if variant else decision_id)


def _questions(unsettled: list[dict]) -> list[dict]:
    out = []
    for d in sorted(unsettled, key=lambda d: d["order"])[:MAX_QUESTIONS]:  # the rest are listed in the brief
        said = ""
        if d["status"] == "Unclear" and d["source"] == "request" and not d["guess"]:
            said = "You said " + " and ".join(f"“{q}”" for q in d["proof"][:2]) + ". "
        out.append({**d["ask"], "question": said + d["ask"]["question"], "stake": d["stake"]})
    return out


def _real_options(d: dict) -> list[str]:
    """The distinct answers on offer. 'Not sure yet' and 'something else' do not describe a project."""
    return [o["said"] for o in d["ask"]["options"]
            if not o.get("open") and o["said"] not in ("something else", "another way", "somewhere else", "other details")]


def _projects_that_fit(core: list[dict]) -> int:
    """How many different projects the message allows at least: the open decisions' answers, multiplied together."""
    return prod(max(1, len(_real_options(d))) for d in core if d["status"] != "Confirmed")


def _two_builders(core: list[dict]) -> list[dict]:
    """Two projects that both follow the message, shown through up to four of its most urgent gaps."""
    out = []
    for d in sorted((d for d in core if d["status"] != "Confirmed"), key=lambda d: d["order"]):
        options = _real_options(d)
        if len(options) >= 2 and not {"yes", "no"} & set(options[:2]):
            out.append({"id": d["id"], "label": d["label"], "a": options[0], "b": options[1]})
    return out[:4]


def _message(questions: list[dict], left: int = 0) -> str:
    if not questions:
        return ""
    many = len(questions) > 1
    lines = [f"Thanks! {'A few quick questions' if many else 'One quick question'} before I start. "
             f"You can reply with just the {'numbers and letters, for example “1B 2A”' if many else 'letter, for example “1B”'}.", ""]
    for i, q in enumerate(questions, 1):
        lines.append(f"{i}. {q['question']}")
        lines += [f"   {o['letter']}) {o['text']}" for o in q["options"]]
        lines.append("")
    if left:
        lines.append(f"{left} more {'question is' if left == 1 else 'questions are'} still open. The brief lists them, and they can be asked after these.")
    return "\n".join(lines).strip()


def _checklist(points, replied, guesses) -> list[str]:
    items = []
    for d in ("pages", "features"):
        if d in guesses:
            continue
        if d in replied:
            if replied[d]["status"] == "Confirmed":
                items.append(replied[d]["value"])
            continue
        items += [p["value"] for p in points if p["decision"] == d and p["status"] == "Confirmed"]
    if not items:
        items = [p["value"] for p in points if p["decision"] == "deliverable" and p["status"] == "Confirmed"]
    tidy = [re.sub(r"^(a|an|the)\s+", "", i, flags=re.I) for i in items]
    return list(dict.fromkeys(t[:1].upper() + t[1:] for t in tidy))


def _brief(decisions: list[dict]) -> str:
    # A phrase such as "I'll send the photos" is the client speaking, so it stays in quotation marks.
    said = lambda v: f"“{v}”" if re.match(r"(i|we)\b", v, re.I) else v
    settled = [f"- {d['label']}: {said(d['value'])}{' (told to the builder)' if d['source'] == 'told' else ''}" for d in decisions if d["status"] == "Confirmed"]
    guessed = [f"- {d['label']}: {d['guess']}" for d in decisions if d["guess"]]
    open_ = [f"- {d['label']}: To be confirmed" for d in decisions if d["status"] != "Confirmed" and not d["guess"]]
    parts = ["PROJECT BRIEF", "", "Confirmed by the client", *(settled or ["- Nothing yet"])]
    if guessed:
        parts += ["", "Builder's guesses, not agreed by the client", *guessed]
    if open_:
        parts += ["", "Still open", *open_]
    return "\n".join(parts)


def _unread(text: str, points, dropped) -> list[dict]:
    """Sentences that no surviving point refers to, so the user can see what may have been missed."""
    out = []
    for start, end in sentences(text):
        if any(p["start"] < end and p["end"] > start for p in points):
            continue
        sentence = text[start:end].strip()
        if "\x00" not in sentence and len(re.findall(r"\w+", sentence)) >= 4:
            out.append({"text": sentence, "start": start, "end": end})
    return out


def parse_reply(reply: str, keys: list[str]) -> dict:
    """Read a reply such as '1B, 2A 14 February'. Ordinary code, no AI."""
    answers, problems = {}, []
    marks = list(re.finditer(r"(?<![\w/.,:])(\d{1,2})\s*[).:\-]?\s*([A-Ha-h])(?![\w'’])", reply))
    for i, m in enumerate(marks):
        number, letter = int(m.group(1)), m.group(2).upper()
        end = marks[i + 1].start() if i + 1 < len(marks) else len(reply)
        detail = reply[m.end():end].strip(" \t\n,;.:)-–").strip()
        question = get_question(keys[number - 1]) if 1 <= number <= len(keys) else None
        if question is None:
            problems.append(f"There is no question {number}.")
        elif letter not in [o["letter"] for o in question["options"]]:
            problems.append(f"Question {number} has no option {letter}.")
        else:
            answers[question["decision"]] = {"key": question["key"], "letter": letter, "detail": detail[:300]}
    if not marks:
        problems.append("No answers found. A reply should look like “1B, 2A 14 February”.")
    return {"answers": answers, "problems": problems}
