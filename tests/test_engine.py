from app.decision_map import CORE, DECISIONS, PACKS, get_question
from app.engine import assess, parse_reply
from app.rules import extract

PICKLES = ("Hi! I need a nice website for my grandmother's pickles. It should have a home page, a pickles page and a "
           "contact page with an order form. I'll send the photos and prices. Can you do it ASAP? My budget is 15,000 rupees.")


def run(text=PICKLES, **kw):
    return assess(text, extract(text), **kw)


def status(result):
    return {d["id"]: d["status"] for d in result["decisions"]}


def strike(phrase):
    at = PICKLES.index(phrase)
    return [(at, at + len(phrase))]


def test_map_has_twelve_core_and_six_packs_of_four():
    assert len(CORE) == 12 and len(PACKS) == 6 and all(len(p["decisions"]) == 4 for p in PACKS)
    assert len(DECISIONS) == 36


def test_numbers_match_the_round_1_plan():
    before, after = run(), run(struck=strike("an order form"))
    assert (before["guess_count"], before["followup_count"]) == (7, 12)
    assert (after["guess_count"], after["followup_count"]) == (8, 4)
    assert status(after)["features"] == "Missing"


def test_first_message_asks_the_five_planned_questions():
    assert [q["key"] for q in run()["questions"]] == [
        "feature_behaviour:order_form", "deadline", "done", "approver", "visual_style"]


def test_reply_settles_four_decisions():
    keys = [q["key"] for q in run()["questions"]]
    parsed = parse_reply("1B, 2A 14 February, 3B, 4A", keys)
    assert parsed["problems"] == []
    after = run(answers=parsed["answers"])
    assert after["guess_count"] == 3
    assert "- Deadline: 14 February" in after["brief"]


def test_reply_formats_people_actually_type():
    keys = [q["key"] for q in run()["questions"]]
    for text in ("1b 2a 14 February 3b 4a", "1) B\n2) A 14 February\n3) B\n4) A", "1-B, 2-A: 14 February, 3-B, 4-A"):
        got = parse_reply(text, keys)["answers"]
        assert {k: v["letter"] for k, v in got.items()} == {
            "feature_behaviour": "B", "deadline": "A", "done": "B", "approver": "A"}, text
        assert got["deadline"]["detail"] == "14 February"


def test_bad_replies_are_explained():
    keys = [q["key"] for q in run()["questions"]]
    assert "no question 9" in parse_reply("9A", keys)["problems"][0]
    assert "no option H" in parse_reply("2H", keys)["problems"][0]
    assert "No answers found" in parse_reply("sounds good!", keys)["problems"][0]


def test_incomplete_or_vague_reply_does_not_settle():
    for detail in ("", "soon"):
        answers = {"deadline": {"key": "deadline", "letter": "A", "detail": detail}}
        assert status(run(answers=answers))["deadline"] == "Unclear"


def test_online_payment_pack_opens_only_from_the_reply():
    is_open = lambda r: next(p["open"] for p in r["packs"] if p["id"] == "payment")
    assert not is_open(run())
    assert is_open(run(answers={"feature_behaviour": {"key": "feature_behaviour:order_form", "letter": "A"}}))


def test_user_guess_still_counts_and_is_marked():
    result = run(guesses={"approver": "the grandmother", "budget": "20,000 rupees"})
    assert result["guess_count"] == 8  # the budget was confirmed until the user changed it
    assert "Builder's guesses, not agreed by the client" in result["brief"]


def test_closed_pack_is_not_counted():
    assert run(closed_packs=["personal"])["followup_count"] == 8


def test_unread_wording_is_listed():
    result = run("Build a site. My uncle used to run a famous bakery in Pune.")
    assert [u["text"] for u in result["unread"]] == ["My uncle used to run a famous bakery in Pune."]


def test_every_question_can_be_answered():
    for d in DECISIONS.values():
        assert 2 <= len(d["options"]) <= 4
        for v in [d["id"], *(f"{d['id']}:{x}" for x in d.get("variants", {}))]:
            assert get_question(v)["options"]


def test_answer_recorded_by_the_builder_is_kept_apart_from_a_reply():
    r = run(answers={"deadline": {"key": "deadline", "letter": "A", "detail": "14 February", "told": True}})
    d = next(d for d in r["decisions"] if d["id"] == "deadline")
    assert (d["status"], d["value"], d["source"]) == ("Confirmed", "14 February", "told")
    assert "Deadline: 14 February (told to the builder)" in r["brief"]


def test_answer_in_own_words_passes_the_same_vague_word_check():
    own = lambda text: run(answers={"deadline": {"key": "deadline", "letter": "", "detail": text, "told": True}})
    status = lambda r: next(d["status"] for d in r["decisions"] if d["id"] == "deadline")
    assert status(own("the day before Holi")) == "Confirmed"
    assert status(own("soon")) == "Unclear"
    assert status(own("")) == "Unclear"  # falls back to the client's "ASAP"


def test_builder_chooses_what_to_ask():
    assert [q["decision"] for q in run(ask=["visual_style", "purpose"])["questions"]] == ["visual_style", "purpose"]
    assert len(run(ask=[d["id"] for d in run()["decisions"]])["questions"]) == 5


def test_every_decision_says_why_it_matters_and_reads_well_in_a_brief():
    for d in DECISIONS.values():
        assert d["why"]
        for key in [d["id"], *(f"{d['id']}:{v}" for v in d.get("variants", {}))]:
            for o in get_question(key)["options"]:
                assert not {"you", "your", "me"} & set(o["said"].replace(",", "").split()), o


def test_projects_that_fit_shrink_as_gaps_close():
    first = run()
    # behaviour 2, deadline 2, done 2, approver 2, style 3, technical 2, purpose 2
    assert first["fits"] == 192
    after = run(answers=parse_reply("1B, 2A 14 February, 3B, 4A", [q["key"] for q in first["questions"]])["answers"])
    assert after["fits"] == 12
    assert run(guesses={"deadline": "14 February"})["fits"] == 192  # a guess does not settle anything


def test_two_builders_both_follow_the_message():
    rows = run()["builders"]
    assert rows[0] == {"id": "feature_behaviour", "label": "How features behave", "a": "they pay online",
                       "b": "the client gets the order and arranges payment"}
    assert len(rows) == 4 and all(r["a"] != r["b"] for r in rows)
