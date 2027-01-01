"""The web server: three API routes and the built page."""
import os
import time
from collections import defaultdict, deque
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import ai, rules
from .decision_map import DECISIONS, get_question
from .engine import assess, parse_reply
from .proof import vague_word

MAX_TEXT = 6000
AI_CALLS_PER_MINUTE = 10

app = FastAPI(title="Unsaid", docs_url=None, redoc_url=None)
_recent: dict[str, deque] = defaultdict(deque)


class ReviewIn(BaseModel):
    text: str = Field(max_length=MAX_TEXT)


class Proposal(BaseModel):
    decision: str = Field(max_length=40)
    kind: str | None = Field(default=None, max_length=40)
    value: str = Field(max_length=600)
    quote: str = Field(max_length=600)


class Answer(BaseModel):
    key: str = Field(max_length=80)
    letter: str = Field(max_length=1)
    detail: str = Field(default="", max_length=300)
    told: bool = False  # the builder recorded it, and it did not come from a pasted reply


class AssessIn(BaseModel):
    text: str = Field(max_length=MAX_TEXT)
    proposals: list[Proposal] = Field(max_length=200)
    struck: list[tuple[int, int]] = Field(default=[], max_length=200)
    answers: dict[str, Answer] = {}
    guesses: dict[str, str] = {}
    closed_packs: list[str] = Field(default=[], max_length=20)
    ask: list[str] = Field(default=[], max_length=40)  # decisions the builder chose to ask about


class KeysIn(BaseModel):
    keys: list[str] = Field(max_length=10)


class ReplyIn(BaseModel):
    reply: str = Field(max_length=3000)
    keys: list[str] = Field(max_length=10)


@app.exception_handler(RequestValidationError)
async def explain_bad_input(_: Request, exc: RequestValidationError):
    too_long = any(e["type"] in ("string_too_long", "too_long") for e in exc.errors())
    message = (f"That text is too long. Please keep the request under {MAX_TEXT:,} characters." if too_long
               else "The page sent something the server could not read. Please reload and try again.")
    return JSONResponse({"message": message}, status_code=422)


@app.get("/api/health")
def health():
    return {"ok": True, "ai": ai.is_configured()}


@app.post("/api/review")
def review(body: ReviewIn, request: Request):
    text = body.text.replace("\x00", "")
    if not text.strip():
        return JSONResponse({"message": "Paste the client's message first."}, status_code=400)
    proposals, mode = _propose(text, _visitor(request))
    result = assess(text, proposals)
    if not result["points"]:
        return JSONResponse({"message": "I could not find a project request in this text. "
                             "Paste the message where the client says what they want made. "
                             + ("" if mode == "ai" else "Only English works at the moment.")}, status_code=400)
    return {"text": text, "mode": mode, "proposals": proposals, "result": result}


@app.post("/api/assess")
def reassess(body: AssessIn):
    proposals = [p.model_dump() for p in body.proposals if p.decision in DECISIONS]
    return assess(body.text, proposals, body.struck, {k: a.model_dump() for k, a in body.answers.items()},
                  {k: v[:500] for k, v in body.guesses.items() if k in DECISIONS}, body.closed_packs, body.ask)


@app.post("/api/questions")
def questions(body: KeysIn):
    """The questions behind a client link. The link holds only their names, so nothing is stored."""
    found = [q for q in map(get_question, body.keys) if q]
    if not found or len(found) != len(body.keys):
        return JSONResponse({"message": "This link is incomplete. Please ask your builder to send it again."}, status_code=400)
    return {"questions": found}


@app.post("/api/reply")
def reply(body: ReplyIn):
    return parse_reply(body.reply, body.keys)


def _propose(text: str, who: str) -> tuple[list[dict], str]:
    by_rules = rules.extract(text)
    if not ai.is_configured() or not _may_call_ai(who):
        return by_rules, "rules"
    try:
        points = ai.extract(text)
    except ai.AIUnavailable:
        return by_rules, "rules"
    # Vague words must always be flagged, so the rules add any the AI left out.
    covered = {p["decision"] for p in points}
    points += [p for p in by_rules if p["decision"] not in covered and vague_word(p["decision"], p["quote"])]
    return points, "ai"


def _visitor(request: Request) -> str:
    # Vercel sets this header itself and overwrites any value a visitor sends. Elsewhere it could be faked.
    if os.getenv("VERCEL"):
        return request.headers.get("x-forwarded-for", "")
    return request.client.host if request.client else ""


def _may_call_ai(who: str) -> bool:
    """A small limit for each visitor, so one person cannot run up the bill."""
    now, calls = time.monotonic(), _recent[who]
    while calls and now - calls[0] > 60:
        calls.popleft()
    if len(calls) >= AI_CALLS_PER_MINUTE:
        return False
    calls.append(now)
    return True


_web = Path(__file__).parent.parent / "web"
if _web.is_dir():
    app.mount("/", StaticFiles(directory=_web, html=True), name="web")
