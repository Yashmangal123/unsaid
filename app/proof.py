"""The proof check. Ordinary code, no AI: a point is Confirmed only if it passes every test."""
import re

VAGUE_TIME = r"asap|a\.s\.a\.p|as soon as possible|soon|quick|quickly|fast|urgent|urgently|immediately|next week|next month|this week|this month|early|later"
VAGUE_STYLE = (r"nice|modern|simple|clean|minimal|minimalist|beautiful|professional|elegant|cool|good|great|attractive|"
               r"stylish|user[- ]friendly|premium|sleek|fancy|awesome|best|basic|unique|eye[- ]catching")
VAGUE_MONEY = r"cheap|affordable|reasonable|low budget|small budget|tight budget|not too expensive|low cost|flexible"
VAGUE_ANY = r"etc|and so on|stuff|things|something|somehow|whatever|like [A-Z]\w+|similar to"

_VAGUE = {
    "deadline": VAGUE_TIME,
    "budget": VAGUE_MONEY,
    "visual_style": VAGUE_STYLE,
    "features": VAGUE_STYLE,
    "feature_behaviour": VAGUE_STYLE,
    "done": VAGUE_STYLE,
}
_HEDGE = re.compile(
    r"\b(maybe|perhaps|possibly|probably|ideally|hopefully|might|not sure|unsure|if possible|or something|"
    r"i think|we think|i guess|could be|around|roughly|approximately|more or less|should (?:we|i|it|there)|do (?:we|i) need)\b", re.I)
_NEGATION = re.compile(r"\b(no|not|never|without|don['’]?t|doesn['’]?t|won['’]?t|isn['’]?t|skip|instead of)\b", re.I)
_MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split()
_NUMBER_WORDS = {w: str(i) for i, w in enumerate(
    "one two three four five six seven eight nine ten eleven twelve".split(), 1)}
_FILLER = set("a an the and or of for to in on by with at is are be will it its this that client clients customer "
              "builder from as page pages site website feature provides supplies sends send supply provide".split())

ONE_ANSWER = {"budget", "deadline"}  # decisions where two different answers are a contradiction


def normalise(text: str) -> tuple[str, list[int]]:
    """Lower-case, straighten quotation marks and collapse spaces. Also map each character to its source."""
    out, where = [], []
    for i, ch in enumerate(text):
        ch = {"’": "'", "‘": "'", "“": '"', "”": '"', "–": "-", "—": "-"}.get(ch, ch)
        if ch.isspace():
            if out and out[-1] != " ":
                out.append(" ")
                where.append(i)
            continue
        low = ch.lower()
        out.append(low if len(low) == 1 else ch)
        where.append(i)
    return "".join(out), where


def find_quote(quote: str, text: str) -> tuple[int, int] | None:
    """Where the quote appears word for word, as (start, end) in the original text."""
    needle = normalise(quote)[0].strip().strip("\"'.,;:!? ")
    if len(needle) < 2:
        return None
    hay, where = normalise(text)
    pos = hay.find(needle)
    while pos != -1:
        end = pos + len(needle)
        before_ok = pos == 0 or not (hay[pos - 1].isalnum() and needle[0].isalnum())
        after_ok = end == len(hay) or not (hay[end].isalnum() and needle[-1].isalnum())
        if before_ok and after_ok:
            return where[pos], where[end - 1] + 1
        pos = hay.find(needle, pos + 1)
    return None


def sentences(text: str) -> list[tuple[int, int]]:
    spans, start = [], 0
    for m in re.finditer(r"[.!?]+(?=\s|$)|\n+", text):
        if text[start:m.end()].strip():
            spans.append((start, m.end()))
        start = m.end()
    if text[start:].strip():
        spans.append((start, len(text)))
    return spans


def facts(s: str) -> set[str]:
    """Numbers, number words and months: the parts of a point that must never be invented."""
    found = {n.replace(",", "").rstrip(".") for n in re.findall(r"\d[\d,.]*", s)}
    for word in re.findall(r"[a-z]+", s.lower()):
        if word in _NUMBER_WORDS:
            found.add(_NUMBER_WORDS[word])
        elif word[:3] in _MONTHS and re.fullmatch(
                r"jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?", word):
            found.add(word[:3])
    return found


def vague_word(decision: str, phrase: str) -> str | None:
    for pattern, flags in ((_VAGUE.get(decision), re.I), (VAGUE_ANY, 0)):
        if pattern:
            m = re.search(rf"\b(?:{pattern})\b", phrase, flags)
            if m:
                return m.group(0)
    return None


def hedge(phrase: str) -> str | None:
    m = _HEDGE.search(phrase)
    return m.group(0) if m else None


def _faithful(value: str, quote: str) -> bool:
    """True if every meaningful word of the value is in the quote."""
    words = lambda s: {w[:5] for w in re.findall(r"[a-z]+", normalise(s)[0]) if w not in _FILLER}
    return words(value) <= words(quote)


def check(proposals: list[dict], text: str) -> tuple[list[dict], list[dict]]:
    """Return (points that survived, points that were dropped with the reason)."""
    kept, dropped, seen = [], [], set()
    spans = sentences(text)
    for p in proposals:
        def drop(reason):
            dropped.append({"decision": p["decision"], "value": p["value"], "quote": p["quote"], "reason": reason})

        at = find_quote(p["quote"], text)
        if at is None:
            drop("The quote is not in the request.")
            continue
        quote = text[at[0]:at[1]]
        if not facts(p["value"]) <= facts(quote):
            drop("A number or date is not in the quote.")
            continue
        s_start, s_end = next(((a, b) for a, b in spans if a <= at[0] < b), (0, len(text)))
        lead = re.split(r"[,;]|\bbut\b", text[s_start:at[0]])[-1]
        if _NEGATION.search(lead):
            drop("The client said they do not want this.")
            continue
        key = (p["decision"], at)
        if key in seen:
            continue
        seen.add(key)

        reason = None
        if word := vague_word(p["decision"], quote):
            reason = f"“{word}” is too vague to build from."
        elif word := hedge(text[s_start:s_end]):
            reason = f"The client was not certain: “{word}”."
        kept.append({
            "decision": p["decision"],
            "kind": p.get("kind"),
            "value": p["value"] if _faithful(p["value"], quote) else quote,
            "quote": quote, "start": at[0], "end": at[1],
            "status": "Unclear" if reason else "Confirmed", "reason": reason,
        })

    for decision in ONE_ANSWER:
        group = [k for k in kept if k["decision"] == decision and k["status"] == "Confirmed" and facts(k["quote"])]
        if len({frozenset(facts(k["quote"])) for k in group}) > 1:
            for k in group:
                k["status"], k["reason"] = "Unclear", "The request gives two different answers."
    return kept, dropped
