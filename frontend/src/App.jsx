import { useEffect, useRef, useState } from "react";
import { post } from "./api.js";
import * as storage from "./storage.js";
import StepFinish from "./StepFinish.jsx";
import StepReview from "./StepReview.jsx";

const MAX = 6000;
const EXAMPLES = [
  ["Pickle shop", "Hi! I need a nice website for my grandmother's pickles. It should have a home page, a pickles page and a contact page with an order form. I'll send the photos and prices. Can you do it ASAP? My budget is 15,000 rupees."],
  ["Cricket turf", "Booking page for our cricket turf, 6 am to 11 pm, live by 20 January, 25,000 rupees."],
  ["App like Uber", "Make an app like Uber, but simple."],
];
// The example from the problem statement, as the review would label it.
const SHOWN = [
  ["Website", "confirmed"], ["Purpose", ""], ["Pages", ""], ["Features", ""], ["How they behave", ""], ["Content", ""],
  ["“modern”", "unclear"], ["“quickly”", "unclear"], ["Budget", ""], ["Technical limits", ""], ["Who approves", ""], ["What “done” means", ""],
];
const EMPTY = { struck: [], answers: {}, guesses: {}, closed_packs: [], ask: [] };
const STEPS = [["paste", "Paste"], ["review", "What they missed"], ["finish", "Send and finish"]];

export default function App() {
  const [saved] = useState(storage.load);
  const [draft, setDraft] = useState(saved?.draft ?? "");
  const [review, setReview] = useState(saved?.review ?? null); // { text, mode, proposals, result }
  const [step, setStep] = useState(saved?.review ? saved.step ?? "review" : "paste");
  const [edits, setEdits] = useState(saved?.edits ?? EMPTY);
  const [sent, setSent] = useState(saved?.sent ?? null); // the message as it was copied, so later replies match its numbers
  const [extra, setExtra] = useState(saved?.extra ?? []);
  const [removed, setRemoved] = useState(saved?.removed ?? []);
  const [brief, setBrief] = useState(saved?.brief ?? null); // only set once the user types in the brief
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [updateError, setUpdateError] = useState("");
  const latest = useRef(0);

  useEffect(() => {
    if (draft || review) storage.save({ draft, review, step, edits, sent, extra, removed, brief });
  }, [draft, review, step, edits, sent, extra, removed, brief]);

  const go = (next) => { setStep(next); setUpdateError(""); window.scrollTo(0, 0); };
  const reset = () => { latest.current++; setEdits(EMPTY); setSent(null); setExtra([]); setRemoved([]); setBrief(null); setError(""); };

  async function start(e) {
    e.preventDefault();
    if (!draft.trim()) {
      setError("Paste the client's message first, or try one of the examples.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const data = await post("/api/review", { text: draft });
      reset();
      setReview(data);
      go("review");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function update(change) {
    const next = { ...edits, ...change };
    const turn = ++latest.current;
    setSaving(true);
    try {
      const result = await post("/api/assess", { text: review.text, proposals: review.proposals, ...next });
      if (turn !== latest.current) return false; // a newer change has already replaced this one
      setEdits(next);
      setReview({ ...review, result });
      setUpdateError("");
      return true;
    } catch (err) {
      setUpdateError(err.message);
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function readReply(reply, keys) {
    try {
      const { answers, problems } = await post("/api/reply", { reply, keys });
      const count = Object.keys(answers).length;
      if (count) {
        // The client's answer replaces any guess or note about the same decision.
        const guesses = Object.fromEntries(Object.entries(edits.guesses).filter(([id]) => !answers[id]));
        if (!(await update({ answers: { ...edits.answers, ...answers }, guesses }))) return { count: 0, problems: ["The reply was not saved. Please try again."] };
      }
      return { count, problems };
    } catch (err) {
      return { count: 0, problems: [err.message] };
    }
  }

  function startOver() {
    if (!window.confirm("Clear this request and everything you added? This cannot be undone.")) return;
    storage.clear();
    reset();
    setDraft("");
    setReview(null);
    go("paste");
  }

  const changed = review && draft.trim() !== review.text.trim();
  const asked = review ? review.result.decisions.filter((d) => edits.ask.includes(d.id) && d.status !== "Confirmed").length : 0;

  return (
    <>
      <header className={`top ${step === "paste" ? "" : "slim"}`}>
        <div className="wrap">
          <h1><span>Un</span>said</h1>
          {step === "paste" && <p>Your client left things out. Find them before you start, and get them answered.</p>}
          <nav aria-label="Steps">
            <ol>
              {STEPS.map(([id, name], i) => (
                <li key={id}>
                  <button type="button" disabled={!review && id !== "paste"} aria-current={step === id ? "step" : undefined} onClick={() => go(id)}>
                    <span>{i + 1}</span> {name}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        </div>
      </header>

      <main className="wrap">
        {updateError && <p className="error" role="alert">{updateError}</p>}

        {step === "paste" && (
          <div className="start">
          <form className="paste" onSubmit={start} noValidate>
            <label htmlFor="request">What did the client write?</label>
            <textarea id="request" rows={8} value={draft} maxLength={MAX} aria-describedby="request-help" aria-invalid={!!error}
              placeholder="Paste the email or chat message here" onChange={(e) => { setDraft(e.target.value); setError(""); }} />
            {draft.length > MAX * 0.9 && <p className="why">{MAX - draft.length} characters left.</p>}
            {error && <p className="error" role="alert">{error}</p>}
            {changed && <p className="note">You changed the message. Reviewing it again clears your answers and guesses.</p>}
            <div className="actions">
              <button type="submit" className="main" disabled={busy}>{busy ? "Reading the message…" : review ? "Review again" : "Find what they missed"}</button>
              {review && <button type="button" className="plain" onClick={startOver}>Start over</button>}
            </div>
            <p className="examples">Or try an example:{" "}
              {EXAMPLES.map(([name, text]) => (
                <button key={name} type="button" className="link" onClick={() => { setDraft(text); setError(""); }}>{name}</button>
              ))}
            </p>
            <p id="request-help" className="why">
              The text goes to this site's server and, when AI is on, to Google's Gemini. The server does not save it. Your work is kept in this browser until you choose “Start over”.
            </p>
          </form>
          <aside>
            <p className="said">“Build a modern website quickly”</p>
            <ul>{SHOWN.map(([name, kind]) => <li key={name} className={kind}>{name}</li>)}</ul>
            <p><b>One decision said, two half-said, nine left out.</b> Unsaid takes you through the gaps one at a time and writes the questions for your client.</p>
          </aside>
          </div>
        )}

        {step === "review" && <StepReview review={review} edits={edits} saving={saving} update={update} onFinish={() => go("finish")} />}

        {step === "finish" && (
          <StepFinish r={review.result} asked={asked} sent={sent} setSent={setSent} onReply={readReply} extra={extra} setExtra={setExtra}
            removed={removed} setRemoved={setRemoved} brief={brief} setBrief={setBrief} onContinue={() => go("review")} />
        )}
      </main>
      <footer className="wrap why">Unsaid can miss things or misread a phrase. Read the brief before you send it.</footer>
    </>
  );
}
