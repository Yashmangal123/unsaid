import { useState } from "react";

export default function Decision({ d, onHover, onGuess, onForgetReply }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const symbol = { Confirmed: "●", Unclear: "▲", Missing: "○" }[d.status];

  const open = () => {
    setDraft(d.guess || (d.status === "Confirmed" ? d.value : "") || "");
    setEditing(true);
  };
  const submit = (e) => {
    e.preventDefault();
    onGuess(d.id, draft.trim());
    setEditing(false);
  };

  return (
    <li className="decision" onMouseEnter={() => onHover(d.id)} onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(d.id)} onBlur={() => onHover(null)}>
      <div className="d-main">
        <strong>{d.label}</strong>
        <span className={`status ${d.status.toLowerCase()}`}><span aria-hidden="true">{symbol}</span> {d.status}</span>
      </div>
      <div className="d-body">
        {d.value && <p>{d.value}</p>}
        {d.source === "reply" && (
          <p className="why">Proof: the client's reply “{d.proof[0]}”. <button type="button" className="link" onClick={() => onForgetReply(d.id)}>Remove this answer</button></p>
        )}
        {d.reason && <p className="why">{d.reason}</p>}
        {d.status !== "Confirmed" && !d.guess && <p className="why">This {d.stake}.</p>}
        {d.guess && !editing && (
          <p className="guess"><b>Your guess:</b> {d.guess} <span className="why">Still counts as a guess until the client agrees.</span></p>
        )}
        {editing ? (
          <form className="edit" onSubmit={submit}>
            <label htmlFor={`g-${d.id}`}>Your version of “{d.label}”</label>
            <input id={`g-${d.id}`} value={draft} maxLength={300} autoFocus onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setEditing(false)} />
            <button type="submit" className="small">Save as my guess</button>
            <button type="button" className="small plain" onClick={() => setEditing(false)}>Cancel</button>
          </form>
        ) : (
          <span className="d-actions">
            <button type="button" className="link" onClick={open} aria-label={`${d.guess ? "Change" : d.status === "Confirmed" ? "Edit" : "Add"} your guess for ${d.label}`}>
              {d.guess ? "Change my guess" : d.status === "Confirmed" ? "Edit" : "Add my guess"}
            </button>
            {d.guess && <button type="button" className="link" onClick={() => onGuess(d.id, "")}>Remove my guess</button>}
          </span>
        )}
      </div>
    </li>
  );
}
