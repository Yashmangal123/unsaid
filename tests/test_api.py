import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app import ai, main

client = TestClient(main.app)


@pytest.fixture(autouse=True)
def no_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    main._recent.clear()


@pytest.mark.parametrize("text", ["", "   \n ", "hello there", "12345", "😀😀😀", "<script>alert(1)</script>"])
def test_text_without_a_request_gets_a_clear_message(text):
    r = client.post("/api/review", json={"text": text})
    assert r.status_code == 400 and len(r.json()["message"]) > 20


def test_too_long_and_malformed_input():
    assert "too long" in client.post("/api/review", json={"text": "a" * 7000}).json()["message"]
    assert client.post("/api/review", json={}).status_code == 422


def test_same_request_twice_gives_the_same_result():
    body = {"text": "I need a website with a contact form by 5 March."}
    assert client.post("/api/review", json=body).json() == client.post("/api/review", json=body).json()


def test_assess_ignores_unknown_decisions_and_checks_proof_again():
    fake = [{"decision": "nonsense", "value": "x", "quote": "x"},
            {"decision": "budget", "value": "9,999 rupees", "quote": "9,999 rupees"}]
    r = client.post("/api/assess", json={"text": "Build a site.", "proposals": fake})
    assert r.status_code == 200 and r.json()["points"] == []


def gemini(points=None, status=200):
    def handler(request):
        assert request.headers["x-goog-api-key"] == "test"
        text = json.dumps({"points": points}) if points is not None else "not json"
        return httpx.Response(status, json={"candidates": [{"content": {"parts": [{"text": text}]}}]})
    return httpx.Client(transport=httpx.MockTransport(handler))


def use_gemini(monkeypatch, http):
    monkeypatch.setenv("GEMINI_API_KEY", "test")
    real = ai.extract
    monkeypatch.setattr(ai, "extract", lambda text: real(text, http))


def test_ai_invention_never_reaches_the_brief(monkeypatch):
    use_gemini(monkeypatch, gemini([
        {"decision": "deliverable", "value": "site", "quote": "site", "kind": "other"},
        {"decision": "pages", "value": "5 pages", "quote": "site", "kind": "other"},
        {"decision": "budget", "value": "50,000", "quote": "budget of 50,000", "kind": "other"}]))
    data = client.post("/api/review", json={"text": "Build a site quickly."}).json()
    assert data["mode"] == "ai"
    assert [p["decision"] for p in data["result"]["points"]] == ["deliverable", "deadline"]
    assert len(data["result"]["dropped"]) == 2


@pytest.mark.parametrize("http", [gemini(status=503), gemini(status=429), gemini(None),
                                  gemini([{"decision": "made_up", "value": "x", "quote": "x", "kind": "other"}])])
def test_ai_failure_falls_back_to_rules(monkeypatch, http):
    use_gemini(monkeypatch, http)
    data = client.post("/api/review", json={"text": "Build a site quickly."}).json()
    assert data["mode"] == "rules" and data["result"]["guess_count"] == 11


def test_visitor_over_the_limit_gets_rules_not_an_error(monkeypatch):
    use_gemini(monkeypatch, gemini([{"decision": "deliverable", "value": "site", "quote": "site", "kind": "other"}]))
    modes = [client.post("/api/review", json={"text": "Build a site."}).json()["mode"] for _ in range(11)]
    assert modes == ["ai"] * 10 + ["rules"]


def test_client_link_questions():
    ok = client.post("/api/questions", json={"keys": ["feature_behaviour:order_form", "deadline"]})
    assert [q["decision"] for q in ok.json()["questions"]] == ["feature_behaviour", "deadline"]
    for keys in ([], ["nonsense"], ["deadline", "nonsense"]):
        assert "incomplete" in client.post("/api/questions", json={"keys": keys}).json()["message"]
