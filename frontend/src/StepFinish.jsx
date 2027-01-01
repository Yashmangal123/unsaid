import { useState } from "react";
import CopyButton from "./CopyButton.jsx";

const EDITED = "\n\nEdited by the builder after the review.";

export default function StepFinish({ r, asked, sent, setSent, onReply, extra, setExtra, removed, setRemoved, brief, setBrief, onContinue }) {
  const [reply, setReply] = useState("");
  const [notes, setNotes] = useState(null);
  const [item, setItem] = useState("");
  const keys = sent?.keys ?? r.questions.map((q) => q.key);

  const checklist = [
    ...r.checklist.filter((c) => !removed.includes(c)).map((text) => ({ text })),
    ...extra.map((text) => ({ text, mine: true })),
  ];
  const edited = brief && brief.text !== r.brief;
  const stale = edited && brief.from !== r.brief;

  async function readReply(e) {
    e.preventDefault();
    const result = await onReply(reply, keys);
    setNotes(result);
    if (result.count && !result.problems.length) {
      setReply("");
      setSent(null);
    }
  }

  return (
    <>
      <div className="cols even">
        <section className="panel">
          <h2><span className="n">1</span>Send this to the client</h2>
          {r.client_message ? (
            <>
              <p className="why">
                {asked === 0 && "These are the most urgent questions still open."}
                {asked > 5 && `You picked ${asked} questions. A short message is easier to answer, so the five most urgent go first.`}
                {asked > 0 && asked <= 5 && "These are the questions you picked, most urgent first."}
              </p>
              <pre tabIndex={0} aria-label="Message for the client">{r.client_message}</pre>
              <CopyButton text={r.client_message} onCopied={() => { setSent({ keys: r.questions.map((q) => q.key), text: r.client_message }); setNotes(null); }}>Copy message</CopyButton>
            </>
          ) : <p>There is nothing left to ask.</p>}
        </section>

        <section className="panel">
          <h2><span className="n">2</span>Add their reply</h2>
          <form onSubmit={readReply}>
            <label htmlFor="reply">Paste what the client sent back</label>
            <textarea id="reply" rows={4} maxLength={3000} value={reply} placeholder="1B, 2A 14 February, 3B" onChange={(e) => setReply(e.target.value)} />
            <p className="why">{sent && sent.text !== r.client_message
              ? "The numbers will be matched to the message you last copied."
              : "It can arrive days later. Your work stays in this browser."}</p>
            <button type="submit" disabled={!reply.trim() || !keys.length}>Update the brief</button>
          </form>
          {notes && (
            <div className="notes" role="status">
              {notes.count > 0 && (
                <p><b>{notes.count} {notes.count === 1 ? "answer" : "answers"} added. {r.guess_count === 0 ? "No guesses left." : `${r.guess_count} ${r.guess_count === 1 ? "guess" : "guesses"} left.`}</b>{" "}
                  {r.guess_count > 0 && <button type="button" className="link" onClick={onContinue}>See what is left</button>}</p>
              )}
              {notes.problems.map((p) => <p key={p} className="error">{p}</p>)}
            </div>
          )}
        </section>
      </div>

      <div className="cols even">
        <section className="panel">
          <h2><span className="n">3</span>Use the brief</h2>
          {stale && (
            <p className="note">The decisions changed after you edited this. <button type="button" className="link" onClick={() => setBrief(null)}>Load the new brief and lose my edits</button></p>
          )}
          <label htmlFor="brief" className="why">Type here to change anything. Your typing is not checked against the client's message.</label>
          <textarea id="brief" rows={16} value={brief?.text ?? r.brief} onChange={(e) => setBrief({ text: e.target.value, from: brief?.from ?? r.brief })} />
          <CopyButton text={(brief?.text ?? r.brief) + (edited ? EDITED : "")}>Copy brief</CopyButton>
          {edited && !stale && <button type="button" className="link gap" onClick={() => setBrief(null)}>Undo my edits</button>}
          {edited && <p className="why">The copy will say that you edited it.</p>}
        </section>

        <section className="panel">
          <h2><span className="n">4</span>Check the deliverables</h2>
          {checklist.length ? (
            <ul className="checklist">
              {checklist.map((c) => (
                <li key={(c.mine ? "mine " : "") + c.text}>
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
          <CopyButton text={checklist.map((c) => `[ ] ${c.text}${c.mine ? " (added by the builder)" : ""}`).join("\n")}>Copy checklist</CopyButton>
        </section>
      </div>
    </>
  );
}
