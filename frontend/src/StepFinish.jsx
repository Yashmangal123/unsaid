import { useState } from "react";
import { clientLink, withLink } from "./link.js";
import CopyButton from "./CopyButton.jsx";

const EDITED = "\n\nEdited by the builder after the review.";

export default function StepFinish({ r, asked, sent, setSent, onReply, extra, setExtra, removed, setRemoved, brief, setBrief, onContinue }) {
  const [reply, setReply] = useState("");
  const [notes, setNotes] = useState(null);
  const [item, setItem] = useState("");
  const shownKeys = r.questions.map((q) => q.key);
  const keys = sent?.keys ?? shownKeys;
  const message = r.client_message && withLink(r.client_message, shownKeys);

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
    <div className="finish">
      <section className="chat">
        <h2>Ask the client</h2>
        {r.client_message ? (
          <>
            <p className="why">
              {asked === 0 && "These are the most urgent questions still open."}
              {asked > 5 && `You picked ${asked} questions. A short message is easier to answer, so the five most urgent go first.`}
              {asked > 0 && asked <= 5 && "These are the questions you picked, most urgent first."}
            </p>
            <div className="bubble out"><pre tabIndex={0} aria-label="Message for the client">{message}</pre></div>
            {/^(localhost|127\.)/.test(location.hostname) && <p className="why">This link opens only on your own computer until the site is online.</p>}
            <div className="right">
              <a className="link" href={clientLink(shownKeys)} target="_blank" rel="noreferrer">See what they will see</a>
              <CopyButton text={message} onCopied={() => { setSent({ keys: shownKeys, text: r.client_message }); setNotes(null); }}>Copy message</CopyButton>
            </div>
          </>
        ) : <p>There is nothing left to ask.</p>}

        <form onSubmit={readReply}>
          <label htmlFor="reply">When they reply, paste it here</label>
          <div className="bubble in">
            <textarea id="reply" rows={3} maxLength={3000} value={reply} placeholder="1B, 2A 14 February, 3B" onChange={(e) => setReply(e.target.value)} />
          </div>
          <p className="why">{sent && sent.text !== r.client_message
            ? "The numbers will be matched to the message you last copied."
            : "It can arrive days later. Your work stays in this browser."}</p>
          <button type="submit" disabled={!reply.trim() || !keys.length}>Update the brief</button>
        </form>
        {notes && (
          <div className="notes" role="status">
            {notes.count > 0 && (
              <p className="success"><b>{notes.count} {notes.count === 1 ? "answer" : "answers"} added. {r.guess_count === 0 ? "No guesses left." : `${r.guess_count} ${r.guess_count === 1 ? "guess" : "guesses"} left.`}</b>{" "}
                {r.guess_count > 0 && <button type="button" className="link" onClick={onContinue}>See what is left</button>}</p>
            )}
            {notes.problems.map((p) => <p key={p} className="error">{p}</p>)}
          </div>
        )}
      </section>

      <section className="paper doc">
        <div className="doc-top">
          <h2>The brief</h2>
          <CopyButton text={(brief?.text ?? r.brief) + (edited ? EDITED : "")}>Copy brief</CopyButton>
        </div>
        {stale && (
          <p className="note">The decisions changed after you edited this. <button type="button" className="link" onClick={() => setBrief(null)}>Load the new brief and lose my edits</button></p>
        )}
        <label htmlFor="brief" className="why">Type in it to change anything. Your typing is not checked against the client's message.</label>
        <textarea id="brief" value={brief?.text ?? r.brief} rows={Math.min(34, (brief?.text ?? r.brief).split("\n").length + 2)}
          onChange={(e) => setBrief({ text: e.target.value, from: brief?.from ?? r.brief })} />
        {edited && <p className="why">The copy will say that you edited it. {!stale && <button type="button" className="link" onClick={() => setBrief(null)}>Undo my edits</button>}</p>}

        <div className="doc-top">
          <h2>Deliverables</h2>
          <CopyButton className="plain" text={checklist.map((c) => `[ ] ${c.text}${c.mine ? " (added by the builder)" : ""}`).join("\n")}>Copy checklist</CopyButton>
        </div>
        {checklist.length ? (
          <ul className="checklist">
            {checklist.map((c) => (
              <li key={(c.mine ? "mine " : "") + c.text}>
                <span><i aria-hidden="true" /> {c.text}{c.mine && <em> (added by you)</em>}</span>
                <button type="button" className="link" aria-label={`Remove ${c.text}`}
                  onClick={() => (c.mine ? setExtra(extra.filter((x) => x !== c.text)) : setRemoved([...removed, c.text]))}>Remove</button>
              </li>
            ))}
          </ul>
        ) : <p>The client has not confirmed anything to deliver yet.</p>}
        <form className="edit" onSubmit={(e) => { e.preventDefault(); const t = item.trim(); if (t && !checklist.some((c) => c.text === t)) setExtra([...extra, t]); setItem(""); }}>
          <label htmlFor="item">Add an item</label>
          <input id="item" value={item} maxLength={120} onChange={(e) => setItem(e.target.value)} />
          <button type="submit" className="plain" disabled={!item.trim()}>Add</button>
        </form>
      </section>
    </div>
  );
}
