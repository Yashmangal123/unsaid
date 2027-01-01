import pytest

from app.proof import check, find_quote


def point(decision, quote, value=None, kind=None):
    return {"decision": decision, "quote": quote, "value": value or quote, "kind": kind}


def statuses(text, *points):
    return [p["status"] for p in check(list(points), text)[0]]


def test_invented_quote_is_dropped():
    kept, dropped = check([point("budget", "my budget is 50,000")], "I need a site.")
    assert kept == [] and "not in the request" in dropped[0]["reason"]


def test_quote_must_match_whole_words():
    assert find_quote("app", "I am happy with a shop") is None


def test_spacing_and_quotation_marks_are_ignored():
    text = "I’ll   send\nthe photos"
    assert text[slice(*find_quote("I'll send the photos", text))] == text


@pytest.mark.parametrize("value", ["three pages", "3 pages", "ready by March"])
def test_number_or_month_missing_from_quote_is_dropped(value):
    assert check([point("pages", "a few pages", value)], "I need a few pages.")[0] == []


def test_value_with_extra_words_falls_back_to_the_quote():
    kept, _ = check([point("features", "order form", "order form with online payment")], "Add an order form.")
    assert kept[0]["value"] == "order form"


def test_vague_hedged_and_contradicting_points_are_unclear():
    assert statuses("Do it ASAP.", point("deadline", "ASAP")) == ["Unclear"]
    assert statuses("Maybe a blog.", point("features", "blog")) == ["Unclear"]
    assert statuses("Ready by 5 March. No, by 9 March.", point("deadline", "by 5 March"),
                    point("deadline", "by 9 March")) == ["Unclear", "Unclear"]


def test_something_the_client_does_not_want_is_dropped():
    assert check([point("features", "online payment", kind="payment")], "We don't need online payment.")[0] == []
