import { useState } from "react";
import RequestText from "./RequestText.jsx";

/** The client's message beside the questions. It can be edited here if the client changes their mind. */
export default function Message({ onEdit, ...shown }) {
  const [draft, setDraft] = useState(null); // null: reading, text: editing
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const close = () => { setDraft(null); setError(""); };

  async function save(e) {
    e.preventDefault();
    if (draft.trim() === shown.text.trim()) return close();
    setBusy(true);
    setError("");
    try {
      await onEdit(draft); // a changed message opens a fresh panel
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <section className="message">
      <div className="message-top">
        <h2>What they wrote</h2>
        {draft === null && <button type="button" className="link" aria-label="Edit the client's message" onClick={() => setDraft(shown.text)}>Edit</button>}
      </div>
      {draft !== null ? (
        <form className="swap" onSubmit={save}>
          <label htmlFor="message" className="sr">Client message</label>
          <textarea id="message" autoFocus rows={10} maxLength={6000} value={draft} disabled={busy} onChange={(e) => { setDraft(e.target.value); setError(""); }} />
          {error && <p className="error" role="alert">{error}</p>}
          <div className="actions">
            <button type="submit" className={busy ? "busy" : ""} disabled={busy}>{busy ? "Reading…" : "Save"}</button>
            <button type="button" className="plain" disabled={busy} onClick={close}>Cancel</button>
          </div>
        </form>
      ) : (
        <>
          <div className="bubble in"><RequestText {...shown} /></div>
          <ul className="key">
            <li><span className="swatch confirmed" /> Confirmed</li>
            <li><span className="swatch unclear" /> Too vague</li>
            {shown.unread.length > 0 && <li><span className="swatch unread-key" /> Not used, so check it</li>}
          </ul>
        </>
      )}
    </section>
  );
}
