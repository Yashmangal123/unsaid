import { useEffect, useRef, useState } from "react";
import { post } from "./api.js";
import Logo from "./Logo.jsx";
import * as storage from "./storage.js";
import StepFinish from "./StepFinish.jsx";
import StepReview from "./StepReview.jsx";

const MAX = 6000;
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
  const [back, setBack] = useState(false); // which way the last move went, so the page slides in from that side
  const latest = useRef(0);
  const here = useRef({});
  here.current = { step, review };

  useEffect(() => {
    if (draft || review) storage.save({ draft, review, step, edits, sent, extra, removed, brief });
  }, [draft, review, step, edits, sent, extra, removed, brief]);

  const show = (next) => {
    const at = (id) => STEPS.findIndex(([x]) => x === id);
    setBack(at(next) < at(here.current.step));
    setStep(next);
    setUpdateError("");
    window.scrollTo(0, 0);
  };
  const go = (next) => {
    if (next !== here.current.step) history.pushState({ step: next }, "");
    show(next);
  };
  // The browser's own Back and Forward buttons move between steps too.
  useEffect(() => {
    history.replaceState({ step: here.current.step }, "");
    const pop = (e) => e.state?.step && show(here.current.review ? e.state.step : "paste");
    addEventListener("popstate", pop);
    return () => removeEventListener("popstate", pop);
  }, []);

  const reset = () => { latest.current++; setEdits(EMPTY); setSent(null); setExtra([]); setRemoved([]); setBrief(null); setError(""); };

  async function start(e) {
    e.preventDefault();
    if (review && !changed) return go("review");
    if (!draft.trim()) {
      setError("Paste the client's message first.");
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

  // The client changed their message. Answers stay, unless the new words speak about the same decision.
  async function editMessage(text) {
    const data = await post("/api/review", { text });
    const renewed = new Set(data.result.points.filter((p) => !review.text.includes(p.quote)).map((p) => p.decision));
    const keep = (o) => Object.fromEntries(Object.entries(o).filter(([id]) => !renewed.has(id)));
    const struck = edits.struck.flatMap(([a, b]) => {
      const at = data.text.indexOf(review.text.slice(a, b));
      return at < 0 ? [] : [[at, at + b - a]];
    });
    const next = { ...edits, struck, answers: keep(edits.answers), guesses: keep(edits.guesses) };
    const result = await post("/api/assess", { text: data.text, proposals: data.proposals, ...next });
    latest.current++;
    setEdits(next);
    setReview({ ...data, result });
    setDraft(data.text);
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
    <div className={`app on-${step}`}>
      <header className="top">
        <div className="wrap">
          <Logo onClick={() => go("paste")} />
          <nav aria-label="Steps">
            <ol>
              {STEPS.map(([id, name], i) => (
                <li key={id} aria-current={step === id ? "step" : undefined} className={i < STEPS.findIndex(([x]) => x === step) ? "past" : undefined}>
                  <span>{i + 1}</span> {name}
                </li>
              ))}
            </ol>
          </nav>
        </div>
      </header>

      <main className="wrap">
        {updateError && <p className="error" role="alert">{updateError}</p>}

        <div key={step} className={`page ${back ? "back" : ""}`}>
        {step === "paste" && (
          <form className="paste" onSubmit={start} noValidate>
            <h2>What did your client leave out?</h2>
            <label htmlFor="request">Client message</label>
            <textarea id="request" rows={7} value={draft} maxLength={MAX} aria-describedby="request-help" aria-invalid={!!error}
              placeholder="Paste an email or chat message" onChange={(e) => { setDraft(e.target.value); setError(""); }} />
            {draft.length > MAX * 0.9 && <p className="why">{MAX - draft.length} characters left.</p>}
            {error && <p className="error" role="alert">{error}</p>}
            {changed && <p className="note">A new message replaces your current review.</p>}
            <div className="actions">
              {review && !changed
                ? <button type="button" className="main" onClick={() => go("review")}>Continue</button>
                : <button type="submit" className={`main ${busy ? "busy" : ""}`} disabled={busy}>{busy ? "Reading the message…" : "Find what they missed"}</button>}
              {changed && <button type="button" className="plain" disabled={busy} onClick={() => { setDraft(review.text); setError(""); go("review"); }}>Keep current review</button>}
              {review && !changed && <button type="button" className="plain" onClick={startOver}>Start over</button>}
            </div>
            <p id="request-help" className="why">
              Messages may be read by Google Gemini. Unsaid does not store them on its server.
            </p>
          </form>
        )}

        {step === "review" && (
          <StepReview key={review.text} review={review} edits={edits} saving={saving} update={update} onEdit={editMessage}
            onBack={() => go("paste")} onFinish={() => go("finish")} />
        )}

        {step === "finish" && (
          <StepFinish r={review.result} asked={asked} sent={sent} setSent={setSent} onReply={readReply} extra={extra} setExtra={setExtra}
            removed={removed} setRemoved={setRemoved} brief={brief} setBrief={setBrief} onBack={() => go("review")} onNew={startOver} />
        )}
        </div>
      </main>
    </div>
  );
}
