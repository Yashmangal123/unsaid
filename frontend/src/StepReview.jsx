import { useEffect, useRef, useState } from "react";
import Fits, { fitsText } from "./Fits.jsx";
import QuestionCard from "./QuestionCard.jsx";
import RequestText from "./RequestText.jsx";

const byOrder = (a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1];
// A gap is anything the client's first message did not settle, even if it has been answered since.
const isGap = (d) => d.status !== "Confirmed" || d.source !== "request";

// Shown when a list of gaps is finished. Not decision ids.
const DONE = "@core-done";
const INTRO = "@intro";
const SMALL_DONE = "@small-done";

export default function StepReview({ review, edits, saving, update, onFinish }) {
  const r = review.result;
  const core = r.decisions.filter((d) => !d.pack);
  const gaps = core.filter(isGap).sort(byOrder);
  const small = r.decisions.filter((d) => d.pack && isGap(d)).sort(byOrder);
  const handled = (d, e = edits) => d.status === "Confirmed" || e.ask.includes(d.id) || !!e.answers[d.id] || !!e.guesses[d.id];

  const firstGap = () => gaps.find((d) => !handled(d))?.id ?? DONE;
  const [current, setCurrent] = useState(() => (r.builders.length > 1 && !gaps.some((d) => handled(d)) ? INTRO : firstGap()));
  const [active, setActive] = useState(null);
  const [skipped, setSkipped] = useState([]);
  const [fresh, setFresh] = useState(null); // the line that just changed, so the brief can show it landing
  const doneRef = useRef(null);
  const d = r.decisions.find((x) => x.id === current);
    useEffect(() => { if (!d) doneRef.current?.focus(); }, [current, !d]);

  const queue = d?.pack ? small : gaps;
  const at = queue.findIndex((x) => x.id === current);

  const advance = (e = edits, skip = skipped) => {
    const open = (x) => x.id !== current && !handled(x, e) && !skip.includes(x.id);
    const next = queue.slice(at + 1).find(open) ?? queue.find(open);
    setCurrent(next?.id ?? (d?.pack ? SMALL_DONE : DONE));
  };

  // Each decision has at most one choice: ask, told or guess.
  async function choose(kind, value) {
    const drop = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== d.id));
    const next = { ask: edits.ask.filter((x) => x !== d.id), answers: drop(edits.answers), guesses: drop(edits.guesses) };
    if (kind === "ask") next.ask.push(d.id);
    if (kind === "told") next.answers[d.id] = value;
    if (kind === "guess") next.guesses[d.id] = value;
    if (!(await update(next))) return;
    setFresh(kind && d.id);
    if (kind) advance({ ...edits, ...next });
  }
  const skip = () => { const s = [...skipped, d.id]; setSkipped(s); advance(edits, s); };

  const toggle = (range, isStruck) =>
    update({ struck: isStruck ? edits.struck.filter(([a, b]) => a !== range[0] || b !== range[1]) : [...edits.struck, range] });
  const togglePack = (id) =>
    update({ closed_packs: edits.closed_packs.includes(id) ? edits.closed_packs.filter((p) => p !== id) : [...edits.closed_packs, id] });
  const openSmall = () => { setSkipped([]); setCurrent((small.find((x) => !handled(x)) ?? small[0]).id); };

  const settled = core.length - r.guess_count;
  const blocks = core.filter((x) => x.status !== "Confirmed" && x.stake === "blocks the start").length;
  const toAsk = r.decisions.filter((x) => edits.ask.includes(x.id) && x.status !== "Confirmed").length;
  const left = gaps.filter((x) => !handled(x)).length;
  const smallOpen = small.filter((x) => !handled(x)).length;
  const hover = (id) => ({ onMouseEnter: () => setActive(id), onMouseLeave: () => setActive(null), onFocus: () => setActive(id), onBlur: () => setActive(null) });

  const line = (x) => (
    <li key={x.id + x.status + (x.guess ?? "")} className={x.id === fresh ? "fresh" : undefined}>
      <button type="button" className={`line ${x.id === current ? "here" : ""}`} onClick={() => setCurrent(x.id)} {...hover(x.id)}>
        <small>{x.label}</small>
        <span>{x.guess || x.value || "To be confirmed"}
          {x.source === "told" && !x.guess && <em> told to you</em>}
          {x.source === "reply" && !x.guess && <em> from their reply</em>}
        </span>
      </button>
    </li>
  );
  const group = (title, kind, list) => list.length > 0 && (
    <div className={`group ${kind}`}>
      <h3>{title} <span>{list.length}</span></h3>
      <ul>{list.map(line)}</ul>
    </div>
  );
  const shown = r.decisions.filter((x) => !x.pack || handled(x));
  const open = (x) => x.status !== "Confirmed" && !x.guess;

  return (
    <div className="desk">
      <div className="col-left">
        <section className="message">
          <h2>What they wrote</h2>
          <div className="bubble in">
            <RequestText text={review.text} points={r.points} struck={edits.struck} unread={r.unread} active={active ?? current} onToggle={toggle} />
          </div>
          <ul className="key">
            <li><span className="swatch confirmed" /> Confirmed</li>
            <li><span className="swatch unclear" /> Too vague</li>
            {r.unread.length > 0 && <li><span className="swatch unread-key" /> Not used, so check it</li>}
          </ul>
          <p className="why">Click a marked phrase to cross it out and see what depended on it.</p>
          {review.mode === "rules" && (
            <p className="mode"><b>Basic mode.</b> The AI step is not available, so only common English phrases were recognised. Check the message for anything missed.</p>
          )}
        </section>

        <section className="count">
          <p className="big" aria-live="polite" key={r.guess_count}>{r.guess_count === 0 ? "No guesses left" : `${r.guess_count} ${r.guess_count === 1 ? "guess" : "guesses"}`}</p>
          <p>{r.guess_count === 0
            ? "All twelve core decisions are settled."
            : `${settled} of ${core.length} decisions are settled.${blocks ? ` ${blocks} of the gaps ${blocks === 1 ? "blocks" : "block"} the start.` : ""}`}</p>
          {r.fits > 1 && (
            <p className="fit-line">{fitsText(r.fits)}. {r.builders.length > 1 && <button type="button" className="link" onClick={() => setCurrent(INTRO)}>See two of them</button>}</p>
          )}
          <ul className="tiles">
            {core.map((x) => (
              <li key={x.id}>
                <button type="button" className={`tile ${x.status.toLowerCase()}`} aria-current={x.id === current || undefined} onClick={() => setCurrent(x.id)} {...hover(x.id)}>
                  {x.label}<span className="sr">: {x.status}</span>
                  <small>{x.guess ? "your guess" : x.status === "Confirmed" ? "" : edits.ask.includes(x.id) ? "to ask" : ""}</small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="col-main">
        {d ? (
          <QuestionCard key={d.id} d={d} saving={saving}
            place={at < 0 ? "From their message" : `${d.pack ? "Smaller detail" : "Gap"} ${at + 1} of ${queue.length}`}
            choice={{ asked: edits.ask.includes(d.id), answer: edits.answers[d.id]?.told ? edits.answers[d.id] : null }}
            onAsk={() => choose("ask")} onTold={(a) => choose("told", a)} onGuess={(g) => choose("guess", g)} onUndo={() => choose(null)}
            onBack={at > 0 ? () => setCurrent(queue[at - 1].id) : null} onNext={skip} />
        ) : current === INTRO && r.builders.length > 0 ? (
          <Fits r={r} headingRef={doneRef} onStart={() => setCurrent(firstGap())} />
        ) : (
          <section className="card">
            <h2 tabIndex={-1} ref={doneRef}>{gaps.length === 0 ? "They settled every core decision" : current !== SMALL_DONE ? "That was the last gap" : "Smaller details done"}</h2>
            <p className="heard">{toAsk ? `You have ${toAsk} ${toAsk === 1 ? "question" : "questions"} for the client.` : "You have not picked any questions, so the message will use the most urgent ones."}{left > 0 && toAsk > 0 && ` You skipped ${left}. Choose its tile to come back to it.`}</p>
            <div className="choices">
              <button type="button" className="big-choice" onClick={onFinish}>Write the message</button>
              {smallOpen > 0 && <button type="button" className="big-choice plain" onClick={openSmall}>Go through {smallOpen} smaller {smallOpen === 1 ? "detail" : "details"}</button>}
            </div>
          </section>
        )}

        <section className="packs">
          <h2>Smaller details for this project</h2>
          {r.packs.filter((p) => p.relevant).map((p) => (
            <details key={p.id} className="pack">
              <summary>
                <b>{p.name}</b>{" "}
                <span className="why">{p.open ? `${r.decisions.filter((x) => x.pack === p.id && x.status !== "Confirmed").length} open, because of ${p.because}` : "Closed by you"}</span>
              </summary>
              {p.open && <ul className="pack-list">{r.decisions.filter((x) => x.pack === p.id).map(line)}</ul>}
              <button type="button" className="link" onClick={() => togglePack(p.id)}>{p.open ? "This does not apply, close it" : "Open it again"}</button>
            </details>
          ))}
        </section>
      </div>

      <section className="paper">
        <h2>Your brief so far</h2>
        {group("Confirmed", "agreed", shown.filter((x) => x.status === "Confirmed"))}
        {group("Your guesses", "guessed", shown.filter((x) => x.guess))}
        {group("To ask", "toask", shown.filter((x) => open(x) && edits.ask.includes(x.id)))}
        {group("Still open", "stillopen", shown.filter((x) => open(x) && !edits.ask.includes(x.id)))}
        <button type="button" className="wide" onClick={onFinish}>{toAsk ? `Send ${toAsk} ${toAsk === 1 ? "question" : "questions"}` : "Go to the message"}</button>
      </section>
    </div>
  );
}
