import { useEffect, useRef, useState } from "react";
import { post } from "./api.js";
import * as storage from "./storage.js";
import CopyButton from "./CopyButton.jsx";
import Decision from "./Decision.jsx";
import RequestText from "./RequestText.jsx";

const MAX = 6000;
const EXAMPLES = [
  ["Pickle shop", "Hi! I need a nice website for my grandmother's pickles. It should have a home page, a pickles page and a contact page with an order form. I'll send the photos and prices. Can you do it ASAP? My budget is 15,000 rupees."],
  ["Cricket turf", "Booking page for our cricket turf, 6 am to 11 pm, live by 20 January, 25,000 rupees."],
  ["App like Uber", "Make an app like Uber, but simple."],
];
const EMPTY = { struck: [], answers: {}, guesses: {}, closed_packs: [] };

export default function App() {
  const [saved] = useState(storage.load);
  const [draft, setDraft] = useState(saved?.draft ?? "");
  const [review, setReview] = useState(saved?.review ?? null); // { text, mode, proposals, result }
  const [edits, setEdits] = useState(saved?.edits ?? EMPTY);
  const [sent, setSent] = useState(saved?.sent ?? null); // the message as it was copied, so later replies match its numbers
  const [extra, setExtra] = useState(saved?.extra ?? []);
  const [removed, setRemoved] = useState(saved?.removed ?? []);
  const [reply, setReply] = useState("");
  const [replyNotes, setReplyNotes] = useState(null);
  const [item, setItem] = useState("");
  const [active, setActive] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [updateError, setUpdateError] = useState("");
  const latest = useRef(0);
  const resultRef = useRef(null);

  useEffect(() => {
    if (draft || review) storage.save({ draft, review, edits, sent, extra, removed });
  }, [draft, review, edits, sent, extra, removed]);

  async function start(e) {
    e?.preventDefault();
    if (!draft.trim()) {
      setError("Paste the client's message first, or try one of the examples.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const data = await post("/api/review", { text: draft });
      latest.current++;
      setReview(data);
      setEdits(EMPTY);
      setSent(null);
      setExtra([]);
      setRemoved([]);
      setReply("");
      setReplyNotes(null);
      setUpdateError("");
      requestAnimationFrame(() => resultRef.current?.focus());
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function update(change) {
    const next = { ...edits, ...change };
    const turn = ++latest.current;
    try {
      const result = await post("/api/assess", { text: review.text, proposals: review.proposals, ...next });
      if (turn !== latest.current) return true; // a newer change has already replaced this one
      setEdits(next);
      setReview({ ...review, result });
      setUpdateError("");
      return true;
    } catch (err) {
      setUpdateError(err.message);
      return false;
    }
  }

  const toggle = (range, isStruck) =>
    update({ struck: isStruck ? edits.struck.filter(([a, b]) => a !== range[0] || b !== range[1]) : [...edits.struck, range] });
  const guess = (id, value) => {
    const guesses = { ...edits.guesses };
    if (value) guesses[id] = value;
    else delete guesses[id];
    update({ guesses });
  };
  const forget = (id) => {
    const answers = { ...edits.answers };
    delete answers[id];
    update({ answers });
  };
  const togglePack = (id) =>
    update({ closed_packs: edits.closed_packs.includes(id) ? edits.closed_packs.filter((p) => p !== id) : [...edits.closed_packs, id] });

  const keys = sent?.keys ?? review?.result.questions.map((q) => q.key) ?? [];

  async function readReply(e) {
    e.preventDefault();
    try {
      const { answers, problems } = await post("/api/reply", { reply, keys });
      const count = Object.keys(answers).length;
      if (count && !(await update({ answers: { ...edits.answers, ...answers } }))) return;
      setReplyNotes({ count, problems });
      if (count && !problems.length) {
        setReply("");
        setSent(null);
      }
    } catch (err) {
      setReplyNotes({ count: 0, problems: [err.message] });
    }
  }

  function startOver() {
    if (!window.confirm("Clear this request and everything you added? This cannot be undone.")) return;
    storage.clear();
    latest.current++;
    setDraft(""); setReview(null); setEdits(EMPTY); setSent(null); setExtra([]); setRemoved([]);
    setReply(""); setReplyNotes(null); setError(""); setUpdateError("");
  }

  const r = review?.result;
  const core = r?.decisions.filter((d) => !d.pack) ?? [];
  const checklist = r ? [...r.checklist.filter((c) => !removed.includes(c)).map((c) => ({ text: c })), ...extra.map((c) => ({ text: c, mine: true }))] : [];
  const checklistText = checklist.map((c) => `[ ] ${c.text}${c.mine ? " (added by the builder)" : ""}`).join("\n");
  const changed = review && draft.trim() !== review.text.trim();

  return (
    <>
      <header className="top">
        <div className="wrap">
          <h1><span>Un</span>said</h1>
          <p>Paste what your client wrote. See what they decided, what you would be guessing, and what to ask.</p>
        </div>
      </header>

      <main className="wrap">
        <form className="paste" onSubmit={start} noValidate>
          <label htmlFor="request">The client's message</label>
          <textarea id="request" rows={review ? 4 : 7} value={draft} maxLength={MAX} aria-describedby="request-help"
            aria-invalid={!!error} placeholder="Paste the email or chat message here"
            onChange={(e) => { setDraft(e.target.value); setError(""); }} />
          <p id="request-help" className="why">
            The text goes to this site's server and, when AI is on, to Google's Gemini. The server does not save it. Your work is kept in this browser until you clear it.
            {draft.length > MAX * 0.9 && ` ${MAX - draft.length} characters left.`}
          </p>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="actions">
            <button type="submit" disabled={busy}>{busy ? "Reading the message…" : review ? "Review again" : "Find the guesses"}</button>
            {review && <button type="button" className="plain" onClick={startOver}>Start over</button>}
            {!review && (
              <span className="examples">Or try:{" "}
                {EXAMPLES.map(([name, text]) => (
                  <button key={name} type="button" className="link" onClick={() => { setDraft(text); setError(""); }}>{name}</button>
                ))}
              </span>
            )}
          </div>
          {changed && <p className="why">You changed the message. “Review again” starts a new review and clears your guesses and answers.</p>}
        </form>

        {r && (
          <>
            <section className="count" tabIndex={-1} ref={resultRef} aria-live="polite">
              <p className="big">{r.guess_count === 0 ? "No guesses left" : `${r.guess_count} ${r.guess_count === 1 ? "guess" : "guesses"}`}</p>
              <p>
                {r.guess_count === 0 ? "The client has settled all twelve core decisions." : "That is what you would be making if you started work now."}
                {r.followup_count > 0 && ` There ${r.followup_count === 1 ? "is" : "are"} also ${r.followup_count} follow-up ${r.followup_count === 1 ? "detail" : "details"} to settle.`}
              </p>
              <div className="strip" aria-hidden="true">{core.map((d) => <i key={d.id} className={d.status.toLowerCase()} />)}</div>
              {review.mode === "rules" && (
                <p className="mode"><b>Basic mode.</b> The AI step is not available, so only common English phrases were recognised. Check the message for anything missed.</p>
              )}
            </section>
            {updateError && <p className="error" role="alert">{updateError}</p>}

            <div className="cols">
              <section className="message">
                <h2>What they wrote</h2>
                <RequestText text={review.text} points={r.points} struck={edits.struck} unread={r.unread} active={active} onToggle={toggle} />
                <ul className="key">
                  <li><span className="swatch confirmed" /> Confirmed</li>
                  <li><span className="swatch unclear" /> Too vague</li>
                  {r.unread.length > 0 && <li><span className="swatch unread-key" /> Not used by any decision, so check it</li>}
                </ul>
                <p className="why">Click a marked phrase to cross it out. Whatever relied on it loses its proof at once.</p>
              </section>

              <section>
                <h2>Twelve core decisions</h2>
                <ul className="decisions">
                  {core.map((d) => <Decision key={d.id} d={d} onHover={setActive} onGuess={guess} onForgetReply={forget} />)}
                </ul>
                <h2>Follow-up details</h2>
                <p className="why">These open only when they matter to this request.</p>
                {r.packs.filter((p) => p.relevant).map((p) => (
                  <details key={p.id} className="pack">
                    <summary>
                      <strong>{p.name}</strong>{" "}
                      {p.open
                        ? <span className="why">{r.decisions.filter((d) => d.pack === p.id && d.status !== "Confirmed").length} open, because of {p.because}</span>
                        : <span className="why">Closed by you</span>}
                    </summary>
                    <button type="button" className="link" onClick={() => togglePack(p.id)}>{p.open ? "This does not apply, close it" : "Open it again"}</button>
                    {p.open && (
                      <ul className="decisions">
                        {r.decisions.filter((d) => d.pack === p.id).map((d) => <Decision key={d.id} d={d} onHover={setActive} onGuess={guess} onForgetReply={forget} />)}
                      </ul>
                    )}
                  </details>
                ))}
                {r.packs.some((p) => !p.relevant) && (
                  <p className="why">Not needed so far: {r.packs.filter((p) => !p.relevant).map((p) => p.name.toLowerCase()).join(", ")}.</p>
                )}
              </section>
            </div>

            <div className="cols even">
              <section className="panel">
                <h2>Ask the client</h2>
                {r.client_message ? (
                  <>
                    <pre tabIndex={0} aria-label="Message for the client">{r.client_message}</pre>
                    <CopyButton text={r.client_message} onCopied={() => { setSent({ keys: r.questions.map((q) => q.key), text: r.client_message }); setReplyNotes(null); }}>Copy message</CopyButton>
                  </>
                ) : <p>There is nothing left to ask. The brief is ready to send.</p>}
              </section>

              <section className="panel">
                <h2>Add their reply</h2>
                <form onSubmit={readReply}>
                  <label htmlFor="reply">Paste what the client sent back</label>
                  <textarea id="reply" rows={4} maxLength={3000} value={reply} placeholder="1B, 2A 14 February, 3B" onChange={(e) => setReply(e.target.value)} />
                  {sent && sent.text !== r.client_message && <p className="why">Numbers will be matched to the message you last copied.</p>}
                  <button type="submit" disabled={!reply.trim() || !keys.length}>Update the brief</button>
                </form>
                {replyNotes && (
                  <div className="notes" role="status">
                    {replyNotes.count > 0 && <p><b>{replyNotes.count} {replyNotes.count === 1 ? "answer" : "answers"} added.</b></p>}
                    {replyNotes.problems.map((p) => <p key={p} className="error">{p}</p>)}
                  </div>
                )}
              </section>
            </div>

            <div className="cols even">
              <section className="panel">
                <h2>The brief</h2>
                <pre tabIndex={0} aria-label="Project brief">{r.brief}</pre>
                <CopyButton text={r.brief}>Copy brief</CopyButton>
                <p className="why">To change a line, edit the decision above. Your changes are marked as yours.</p>
              </section>
              <section className="panel">
                <h2>Deliverables checklist</h2>
                {checklist.length ? (
                  <ul className="checklist">
                    {checklist.map((c, i) => (
                      <li key={c.text + i}>
                        <span>☐ {c.text}{c.mine && <em> (added by you)</em>}</span>
                        <button type="button" className="link" aria-label={`Remove ${c.text}`}
                          onClick={() => (c.mine ? setExtra(extra.filter((x) => x !== c.text)) : setRemoved([...removed, c.text]))}>Remove</button>
                      </li>
                    ))}
                  </ul>
                ) : <p>The client has not confirmed anything to deliver yet.</p>}
                <form className="edit" onSubmit={(e) => { e.preventDefault(); const t = item.trim(); if (t && !checklist.some((c) => c.text === t)) setExtra([...extra, t]); setItem(""); }}>
                  <label htmlFor="item">Add an item</label>
                  <input id="item" value={item} maxLength={120} onChange={(e) => setItem(e.target.value)} />
                  <button type="submit" className="small plain" disabled={!item.trim()}>Add</button>
                </form>
                <CopyButton text={checklistText}>Copy checklist</CopyButton>
              </section>
            </div>
          </>
        )}
      </main>
      <footer className="wrap why">Unsaid can miss things or misread a phrase. Read the brief before you send it.</footer>
    </>
  );
}
