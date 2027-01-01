"""Loads the decision map. To add a pack or a question, edit decisions.json."""
import json
import re
from pathlib import Path

_DATA = json.loads((Path(__file__).parent / "decisions.json").read_text(encoding="utf-8"))

CORE = _DATA["core"]
PACKS = _DATA["packs"]
CORE_IDS = [d["id"] for d in CORE]
DECISIONS = {d["id"]: d for d in CORE}
PACK_OF = {}
for _pack in PACKS:
    for _d in _pack["decisions"]:
        DECISIONS[_d["id"]] = _d
        PACK_OF[_d["id"]] = _pack["id"]

# Within one stake, questions follow this order; follow-ups come after core decisions.
_ASK_ORDER = ["deliverable", "pages", "features", "feature_behaviour", "deadline", "done", "approver",
              "budget", "visual_style", "content", "technical", "purpose"]
_ORDER = {d: i for i, d in enumerate(_ASK_ORDER + list(PACK_OF))}
_STAKES = ["blocks the start", "changes the price", "can wait"]

FEATURE_KINDS = ["order_form", "booking", "contact_form", "payment", "login", "form",
                 "catalogue", "languages", "other"]


def ask_order(decision_id: str) -> tuple:
    return _STAKES.index(DECISIONS[decision_id]["stake"]), _ORDER[decision_id]


# For these answers the detail says everything, so it replaces the wording of the option.
_PLACEHOLDERS = {"by a fixed date", "a fixed amount", "something else", "another way", "somewhere else", "other details"}


def _said(option: dict) -> str:
    """The option as a brief would state it: 'the client alone', where the client reads 'you alone'."""
    return option.get("said") or re.sub(r"\s*\(please.*?\)", "", option["text"])


def get_question(key: str) -> dict | None:
    """A key is a decision id, or 'id:variant' when the wording depends on a feature."""
    decision_id, _, variant = key.partition(":")
    decision = DECISIONS.get(decision_id)
    if decision is None:
        return None
    source = decision.get("variants", {}).get(variant) if variant else decision
    if source is None:
        return None
    options = [dict(o, letter="ABCDEFGH"[i], said=_said(o), replace=_said(o) in _PLACEHOLDERS)
               for i, o in enumerate(source["options"])]
    return {"key": key, "decision": decision_id, "question": source["question"], "options": options}
