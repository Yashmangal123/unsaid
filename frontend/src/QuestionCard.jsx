import { useEffect, useRef, useState } from "react";

const SYMBOL = { Confirmed: "●", Unclear: "▲", Missing: "○" };

export function Status({ status }) {
  return <span className={`status ${status.toLowerCase()}`}><span aria-hidden="true">{SYMBOL[status]}</span> {status}</span>;
}

// The card has its own "something else" choice, so the matching options in the client's message are not repeated.
const VAGUE_OPTION = /else|another|other/;

/** One gap at a time: what the client wrote, why it matters, and what the builder wants to do about it. */
export default function QuestionCard({ d, place, choice, saving, onAsk, onTold, onGuess, onUndo, onBack, onNext }) {
  const answer = choice.answer;
  const [letter, setLetter] = useState(answer?.letter ?? (d.guess ? "" : null)) // null: nothing picked yet, "": own words;
  const [detail, setDetail] = useState(answer?.detail ?? d.guess ?? "");
  const [hint, setHint] = useState("");
  const heading = useRef(null);
  useEffect(() => heading.current?.focus(), [d.id]);

  const options = d.ask.options.filter((o) => !(o.replace && VAGUE_OPTION.test(o.said)));
  const option = d.ask.options.find((o) => o.letter === letter);
  const text = detail.trim();
  const written = d.source === "request" && d.proof.length > 0;

  const use = (send) => {
    if (!option && !text) return setHint("Type the answer first.");
    if (option?.detail && !text) return setHint("Add the detail for that answer first.");
    setHint("");
    send(option, text);
  };
  const told = () => use((o, t) => onTold({ key: d.ask.key, letter: o?.letter ?? "", detail: t, told: true }));
  const guess = () => use((o, t) => onGuess(!o ? t : t && o.replace ? t : t ? `${o.said}: ${t}` : o.said));

  return (
    <section className="card" aria-labelledby="card-title">
      <div className="card-top">
        <span>{place}</span>
        <span className="stake">{d.status === "Confirmed" ? "Settled" : `This ${d.stake}`}</span>
      </div>
      <h2 id="card-title" tabIndex={-1} ref={heading}>{d.label} <Status status={d.status} /></h2>
      <p className="lead">
        {written && d.status === "Confirmed" && <>They wrote <q>{d.proof.join("”, “")}</q>, so this is settled.</>}
        {written && d.status === "Unclear" && <>They wrote <q>{d.proof.join("”, “")}</q>. {d.reason?.replace(/^“.*?” is/, "That is")}</>}
        {d.source === "reply" && <>Their reply says: {d.value}. {d.reason}</>}
        {d.source === "told" && <>You recorded this from the client: {d.value}. {d.reason}</>}
        {!d.source && <>They did not mention this.</>}
      </p>
      <p><b>Why it matters:</b> {d.why}</p>

      {d.status !== "Confirmed" && (
        <div className="ask">
          <p className="ask-q">“{d.ask.question}”</p>
          <button type="button" disabled={saving} onClick={onAsk}>{choice.asked ? "✓ On your list to ask" : "Ask the client this"}</button>
        </div>
      )}

      <fieldset>
        <legend>{d.status === "Confirmed" ? "Need to change it?" : "Already have an answer?"}</legend>
        <div className="options">
          {options.map((o) => (
            <label key={o.letter} className={letter === o.letter ? "on" : ""}>
              <input type="radio" name={`o-${d.id}`} checked={letter === o.letter} onChange={() => { setLetter(o.letter); setHint(""); }} />
              {o.said}
            </label>
          ))}
          <label className={letter === "" ? "on" : ""}>
            <input type="radio" name={`o-${d.id}`} checked={letter === ""} onChange={() => { setLetter(""); setHint(""); }} />
            something else
          </label>
        </div>
        {letter !== null && <>
        <label className="detail" htmlFor="detail">{option && !option.detail ? "Anything to add (optional)" : option ? "Add the detail" : "Type the answer"}</label>
        <input id="detail" value={detail} maxLength={200} onChange={(e) => { setDetail(e.target.value); setHint(""); }} />
        {hint && <p className="error" role="alert">{hint}</p>}
        <div className="actions">
          <button type="button" className="plain" disabled={saving} onClick={told}>The client told me this</button>
          <button type="button" className="plain" disabled={saving} onClick={guess}>This is my guess</button>
        </div>
        <p className="why">A guess is marked as yours and still counts until the client agrees.</p>
        </>}
      </fieldset>

      <div className="card-nav">
        <button type="button" className="link" onClick={onBack} disabled={!onBack}>Back</button>
        {(choice.asked || answer || d.guess) && <button type="button" className="link" onClick={onUndo}>Clear my choice</button>}
        <button type="button" className="link" onClick={onNext}>Skip for now</button>
      </div>
    </section>
  );
}
