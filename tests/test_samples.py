"""Twelve invented requests, labelled before the first run, put through the rules-only mode."""
import json
from pathlib import Path

import pytest

from app.engine import assess
from app.rules import extract

SAMPLES = json.loads((Path(__file__).parent / "samples.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("s", SAMPLES, ids=lambda s: s["name"])
def test_no_invented_or_wrongly_confirmed_points(s):
    expected = s["confirmed"]
    for p in assess(s["text"], extract(s["text"]))["points"]:
        assert p["quote"] == s["text"][p["start"]:p["end"]]
        if p["status"] == "Confirmed":
            assert p["decision"] in expected or p["decision"] in s["unclear"], p
        assert p["decision"] not in s.get("absent", []), p


@pytest.mark.parametrize("s", SAMPLES, ids=lambda s: s["name"])
def test_vague_points_are_unclear(s):
    status = {d["id"]: d["status"] for d in assess(s["text"], extract(s["text"]))["decisions"]}
    assert {d: status[d] for d in s["unclear"]} == {d: "Unclear" for d in s["unclear"]}


def recall():
    found = total = 0
    missed = []
    for s in SAMPLES:
        points = [p for p in assess(s["text"], extract(s["text"]))["points"] if p["status"] == "Confirmed"]
        for decision, details in s["confirmed"].items():
            for detail in details:
                total += 1
                if any(p["decision"] == decision and detail.lower() in p["quote"].lower() for p in points):
                    found += 1
                else:
                    missed.append((s["name"], decision, detail))
    return found, total, missed


def test_finds_at_least_85_percent_of_stated_details():
    found, total, missed = recall()
    print(f"\nFound {found} of {total} stated details. Missed: {missed}")
    assert found / total >= 0.85


@pytest.mark.parametrize("s", SAMPLES, ids=lambda s: s["name"])
def test_deleting_the_proof_removes_the_point(s):
    """Delete each confirmed phrase, run everything again, and the point must be gone."""
    text = s["text"]
    for p in assess(text, extract(text))["points"]:
        if p["status"] != "Confirmed" or text.lower().count(p["quote"].lower()) > 1:
            continue
        shorter = text[:p["start"]] + text[p["end"]:]
        again = assess(shorter, extract(shorter))["points"]
        assert not any(q["decision"] == p["decision"] and q["quote"].lower() == p["quote"].lower() for q in again)


@pytest.mark.parametrize("text, decision, value", [
    ("I need a portfolio website. Budget $500. I'll send photos.", "budget", "$500"),
    ("mujhe ek website chahiye, budget 10000 hai", "budget", "10000"),
    ("I need a website. Should be ready before Diwali.", "deadline", "before Diwali"),
    ("I need a website. Colors should be brown and cream.", "visual_style", "brown and cream"),
    ("I need a dashboard. It must use our PostgreSQL database.", "technical", "must use our PostgreSQL database"),
    ("I need a website. We own the domain cafebloom.in.", "domain", "We own the domain cafebloom.in"),
    ("I need a website with about us and contact.", "pages", "about us, contact"),
])
def test_phrases_missed_in_earlier_trials(text, decision, value):
    d = next(d for d in assess(text, extract(text))["decisions"] if d["id"] == decision)
    assert (d["status"], d["value"]) == ("Confirmed", value)
