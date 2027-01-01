import { useEffect, useRef, useState } from "react";

const SYMBOL = { Confirmed: "●", Unclear: "▲", Missing: "○" };

export function Status({ status }) {
  return <span className={`status ${status.toLowerCase()}`}><span aria-hidden="true">{SYMBOL[status]}</span> {status}</span>;
}

// The card has its own "something else" choice, so the matching options in the client's message are not repeated.
const VAGUE_OPTION = /else|another|other/;

/** One gap at a time: what the client wrote, the question, why it matters, and what the builder wants to do about it. */
export default function QuestionCard({ d, place, choice, saving, onAsk, onTold, onGuess, onUndo, onBack, onNext }) {
  const answer = choice.answer;
  const [knows, setKnows] = useState(!!answer || !!d.guess);
  const [letter, setLetter] = useState(answer?.letter ?? (d.guess ? "" : null)); // null: nothing picked yet, "": own words
  const [detail, setDetail] = useState(answer?.detail ?? d.guess ?? "");
  const [hint, setHint] = useState("");
  const heading = useRef(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), [d.id]);

  const options = d.ask.options.filter((o) => !(o.replace && VAGUE_OPTION.test(o.said)));
  const option = options.find((o) => o.letter === letter);
  const text = detail.trim();
  const settled = d.status === "Confirmed";
  const pick = (value) => { setLetter(value); setHint(""); };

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
        {!settled && <span className="stake">This {d.stake}</span>}
      </div>
      <p className="topic"><b>{d.label}</b> <Status status={d.status} /></p>
      <p className="heard">
        {d.source === "request" && <>They wrote <q>{d.proof.join("”, “")}</q>{settled ? ", so this is settled." : `. ${(d.reason ?? "").replace(/^“.*?” is/, "That is")}`}</>}
        {d.source === "reply" && <>Their reply says: {d.value}. {d.reason}</>}
        {d.source === "told" && <>You recorded this from the client: {d.value}. {d.reason}</>}
        {!d.source && <>They did not mention this.</>}
      </p>
      <h2 id="card-title" tabIndex={-1} ref={heading}>{settled ? "Need to change it?" : d.ask.question}</h2>
      <p className="reason">{d.why}</p>

      <div className="choices">
        {!settled && (
          <button type="button" className="big-choice" disabled={saving} onClick={onAsk}>{choice.asked ? "✓ On your list to ask" : "Ask the client"}</button>
        )}
        <button type="button" className="big-choice plain" aria-expanded={knows} onClick={() => setKnows(!knows)}>{settled ? "Change it" : "I have an answer"}</button>
      </div>

      {knows && (
        <fieldset>
          <legend>What is the answer?</legend>
          <div className="options">
            {[...options, { letter: "", said: "something else" }].map((o) => (
              <label key={o.letter} className={letter === o.letter ? "on" : ""}>
                <input type="radio" name={`o-${d.id}`} checked={letter === o.letter} onChange={() => pick(o.letter)} />
                {o.said}
              </label>
            ))}
          </div>
          {letter !== null && (
            <>
              <label htmlFor="detail">{option && !option.detail ? "Anything to add (optional)" : option ? "Add the detail" : "Type the answer"}</label>
              <input id="detail" value={detail} maxLength={200} onChange={(e) => { setDetail(e.target.value); setHint(""); }} />
              {hint && <p className="error" role="alert">{hint}</p>}
              <div className="actions">
                <button type="button" disabled={saving} onClick={told}>The client told me this</button>
                <button type="button" className="plain" disabled={saving} onClick={guess}>This is my guess</button>
              </div>
              <p className="why">A guess is marked as yours and still counts until the client agrees.</p>
            </>
          )}
        </fieldset>
      )}

      <div className="card-nav">
        <button type="button" className="link" onClick={onBack} disabled={!onBack}>Back</button>
        {(choice.asked || answer || d.guess) && <button type="button" className="link" onClick={onUndo}>Clear my choice</button>}
        <button type="button" className="link" onClick={onNext}>Skip for now</button>
      </div>
    </section>
  );
}
