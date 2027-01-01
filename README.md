# Unsaid

Paste a client's project request. Unsaid shows what the client decided, what you would be guessing, and what to ask next.

Built by CodeCrafts (Yash Mangal) for the BriefReady problem in the Meet and Build Hackathon, Round 2.

## What makes it different

1. **It shows what a vague message really means.** "At least 192 different projects fit this message", with two of them side by side. The number falls as gaps close.
2. **The client answers by tapping.** The message includes a link. The client taps answers on a phone and sends back one line, such as "1A, 2B". There is no account, and nothing is stored.
3. **The AI cannot confirm anything.** Plain code demands the client's exact words first. Cross out a phrase and watch the decision lose its proof.
4. **Your guesses stay guesses** until the client agrees.

## Run it

You need Python 3.10 or newer. Node is not needed, because the built page is in `web/`.

```bash
python3 -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app
```

Open http://localhost:8000. It works without a key, in basic mode. To try it, paste this message. Basic mode finds 7 guesses in it.

> Hi! I need a nice website for my grandmother's pickles. It should have a home page, a pickles page and a contact page with an order form. I'll send the photos and prices. Can you do it ASAP? My budget is 15,000 rupees.

| Variable | Needed | What it does |
| --- | --- | --- |
| `GEMINI_API_KEY` | No | Turns on the AI step. Without it the app uses its built-in English rules and says so on the page. |
| `GEMINI_MODEL` | No | Another Gemini model name. The default is `gemini-3.5-flash-lite`. |

Google uses free-tier Gemini requests to improve its products. Use a paid-tier key for real client messages.

## What it does

The steps go in order, with Back and Next. The logo returns to the first page and keeps your work.

**Step 1, Client request.** Paste the client's message.

**Step 2, Gap review**
- Opens with two different projects that both follow the message, and how many fit it.
- Labels twelve core decisions as Confirmed, Unclear or Missing, with the client's exact words as proof, and counts the guesses.
- Takes you through the gaps one at a time and says why each one matters. For each, you ask the client, record what the client told you, or write your own guess. A guess is marked as yours and still counts.
- Opens smaller details only when they matter: orders, online payment, accounts, personal data, content and language, launch.
- Lets you test the proof. Click a marked phrase to cross it out, and the label that relied on it changes at once.
- **Edit** changes the client's message if they change their mind. Other answers stay. New wording about a decision replaces an old answer to it.

**Step 3, Project brief**
- Writes a client message with at most five questions, most urgent first. The client can type "1B, 2A 14 February" or open the link and tap the answers.
- Reads that reply and updates the brief.
- Gives you a brief you can type into, and a deliverables checklist, both ready to copy.

## How it works

```
message ─► Gemini, one call ──┐
           (or rules.py)      ├─► proof.py ─► engine.py ─► labels, count, questions, brief
                              │   checks      decides
           proposes points ───┘
```

The AI only proposes points. Plain Python code decides the labels, so the same points always give the same result.

`proof.py` applies these tests to every point:

- The quote must appear in the message, as whole words.
- Every number and month in the value must be in the quote. If the value adds other words, the quote is shown instead.
- "We don't need a blog" cannot confirm a blog.
- A vague word such as "nice" or "ASAP" gives Unclear.
- A hedge in the same sentence, such as "maybe" or "around", gives Unclear.
- Two different answers to one decision make both Unclear.

| File | Job |
| --- | --- |
| `app/main.py` | Web server: `/api/review`, `/api/assess`, `/api/reply`, `/api/questions`, `/api/health`, and the page |
| `app/ai.py` | The one Gemini call |
| `app/rules.py` | The same job without AI, in English |
| `app/proof.py` | The proof tests |
| `app/engine.py` | Labels, count, questions, reply reader, brief and checklist |
| `app/decisions.json` | The 36 decisions, their questions and why each one matters |
| `frontend/` | Source of the React page |

There is no database. The server does not save or log messages. Your work stays in your browser's local storage until you press "Start over".

## Testing

87 automated tests passed on the finished server code. They are kept out of this version to keep it small, and can be read [in the project history](https://github.com/Yashmangal123/unsaid/tree/b4c1f10bcc03ec02c761586d583ab0f08f5bf724c3a4a06e2ee7256090581d65/tests). They use twelve invented requests. Claude wrote and labelled them before the first run. They also delete each proof phrase in turn and check that its point disappears.

A full walk through the site in Google Chrome also passed, on desktop and phone sizes. [Its script](https://github.com/Yashmangal123/unsaid/blob/b4c1f10bcc03ec02c761586d583ab0f08f5bf724c3a4a06e2ee7256090581d65/frontend/journey.mjs) is in the history too.

To change the page, run `npm install` and `npm run dev` in `frontend/` beside the Python server, then `npm run build`.

## Deploy on Vercel

Import the repository at https://vercel.com/new and deploy. Vercel finds the app in `app/main.py`. Add `GEMINI_API_KEY` under Settings, Environment Variables, and redeploy.

## Limits

- Basic mode knows common English phrases only. It misses unusual wording.
- The sample results are for basic mode. Some rules were added after seeing what the first trials missed, so expect a lower score on new messages.
- The AI can miss a point or put it under the wrong decision. The proof tests stop invented quotes, not every misreading.
- "Projects that fit" multiplies the answers Unsaid offers for each open core decision. It is a minimum, not a measurement.
- The limit of ten AI reviews a minute for each visitor is held in memory, so it is approximate when Vercel runs several copies. Set a spending cap in Google's console as well.
- It has not been tested with working freelancers yet.

## What comes next

1. **Test with real freelancers.** Everything so far was tested on invented messages. Real ones will show which decisions and questions are wrong.
2. **Hindi and Hinglish without AI.** Many Indian clients write this way, and basic mode barely reads it.
3. **Whole chat threads.** Decisions change over several messages. The brief should show which answer is the latest and when it changed.

## Disclosure

Claude (Anthropic) was used heavily: it wrote the code, tests and documents under Yash Mangal's direction. Gemini (Google) is the AI step inside the product. The libraries are FastAPI, Uvicorn, Pydantic, HTTPX, React, Vite and pytest, and Playwright for the browser check. The fonts are Schibsted Grotesk and Source Sans 3, under the SIL Open Font License. No template or earlier code was reused.
