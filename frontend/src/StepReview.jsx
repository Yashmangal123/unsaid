import { useEffect, useRef, useState } from "react";
import QuestionCard, { Status } from "./QuestionCard.jsx";
import RequestText from "./RequestText.jsx";

const byOrder = (a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1];
// A gap is anything the client's first message did not settle, even if it has been answered since.
const isGap = (d) => d.status !== "Confirmed" || d.source !== "request";

// Shown when a list of gaps is finished. Not decision ids.
const DONE = "@core-done";
const SMALL_DONE = "@small-done";

export default function StepReview({ review, edits, saving, update, onFinish }) {
  const r = review.result;
  const core = r.decisions.filter((d) => !d.pack);
  const gaps = core.filter(isGap).sort(byOrder);
  const small = r.decisions.filter((d) => d.pack && isGap(d)).sort(byOrder);
  const handled = (d, e = edits) => d.status === "Confirmed" || e.ask.includes(d.id) || !!e.answers[d.id] || !!e.guesses[d.id];

  const [current, setCurrent] = useState(() => gaps.find((d) => !handled(d))?.id ?? DONE);
  const [active, setActive] = useState(null);
  const [skipped, setSkipped] = useState([]);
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
    if ((await update(next)) && kind) advance({ ...edits, ...next });
  }
  const skip = () => { const s = [...skipped, d.id]; setSkipped(s); advance(edits, s); };

  const toggle = (range, isStruck) =>
    update({ struck: isStruck ? edits.struck.filter(([a, b]) => a !== range[0] || b !== range[1]) : [...edits.struck, range] });
  const togglePack = (id) =>
    update({ closed_packs: edits.closed_packs.includes(id) ? edits.closed_packs.filter((p) => p !== id) : [...edits.closed_packs, id] });
  const openSmall = () => { setSkipped([]); setCurrent((small.find((x) => !handled(x)) ?? small[0]).id); };

  const mark = (x) => edits.guesses[x.id] ? "your guess" : edits.ask.includes(x.id) && x.status !== "Confirmed" ? "to ask" : x.source === "told" ? "told to you" : x.source === "reply" ? "from their reply" : "";
  const row = (x) => (
    <li key={x.id}>
      <button type="button" className={`row ${x.id === current ? "here" : ""}`} aria-current={x.id === current || undefined}
        onClick={() => setCurrent(x.id)} onMouseEnter={() => setActive(x.id)} onMouseLeave={() => setActive(null)}
        onFocus={() => setActive(x.id)} onBlur={() => setActive(null)}>
        <span><b>{x.label}</b> <span className="val">{x.guess || x.value || "Not mentioned"}</span></span>
        <span className="side"><Status status={x.status} />{mark(x) && <small>{mark(x)}</small>}</span>
      </button>
    </li>
  );

  const settled = core.length - r.guess_count;
  const blocks = core.filter((x) => x.status !== "Confirmed" && x.stake === "blocks the start").length;
  const toAsk = r.decisions.filter((x) => edits.ask.includes(x.id) && x.status !== "Confirmed").length;
  const left = gaps.filter((x) => !handled(x)).length;
  const smallOpen = small.filter((x) => !handled(x)).length;

  return (
    <>
      <section className="count" aria-live="polite">
        <p className="big">{r.guess_count === 0 ? "No guesses left" : `${r.guess_count} ${r.guess_count === 1 ? "guess" : "guesses"}`}</p>
        <div>
          <p>{r.guess_count === 0
            ? "All twelve core decisions are settled."
            : `${settled} of ${core.length} core decisions are settled. If you start now, you would be guessing the other ${r.guess_count === 1 ? "one" : r.guess_count}${blocks ? `, and ${blocks} of them ${blocks === 1 ? "blocks" : "block"} the start` : ""}.`}</p>
          <div className="strip" aria-hidden="true">{core.map((x) => <i key={x.id} className={`${x.status.toLowerCase()} ${x.id === current ? "here" : ""}`} />)}</div>
        </div>
        {review.mode === "rules" && (
          <p className="mode"><b>Basic mode.</b> The AI step is not available, so only common English phrases were recognised. Check the message for anything missed.</p>
        )}
      </section>

      <div className="review">
        <section className="message">
          <h2>What they wrote</h2>
          <RequestText text={review.text} points={r.points} struck={edits.struck} unread={r.unread} active={active ?? current} onToggle={toggle} />
          <ul className="key">
            <li><span className="swatch confirmed" /> Confirmed</li>
            <li><span className="swatch unclear" /> Too vague</li>
            {r.unread.length > 0 && <li><span className="swatch unread-key" /> Not used, so check it</li>}
          </ul>
          <p className="why">Wrong? Click a marked phrase to cross it out. Whatever relied on it loses its proof.</p>
        </section>

        <div className="now">
          {d && (
            <QuestionCard key={d.id} d={d} saving={saving}
              place={at < 0 ? "From their message" : `${d.pack ? "Smaller detail" : "Gap"} ${at + 1} of ${queue.length}`}
              choice={{ asked: edits.ask.includes(d.id), answer: edits.answers[d.id]?.told ? edits.answers[d.id] : null }}
              onAsk={() => choose("ask")} onTold={(a) => choose("told", a)} onGuess={(g) => choose("guess", g)} onUndo={() => choose(null)}
              onBack={at > 0 ? () => setCurrent(queue[at - 1].id) : null} onNext={skip} />
          )}
          {!d && (
            <section className="card">
              <h2 tabIndex={-1} ref={doneRef}>{gaps.length === 0 ? "They settled every core decision" : current === DONE ? "That was the last gap" : "Smaller details done"}</h2>
              <p className="lead">{toAsk ? `You have ${toAsk} ${toAsk === 1 ? "question" : "questions"} for the client.` : "You have not picked any questions, so the message will use the most urgent ones."}{left > 0 && toAsk > 0 && ` You skipped ${left}. Choose its line in the list to come back to it.`}</p>
              <div className="actions">
                <button type="button" onClick={onFinish}>Write the message</button>
                {smallOpen > 0 && <button type="button" className="plain" onClick={openSmall}>Go through {smallOpen} smaller {smallOpen === 1 ? "detail" : "details"}</button>}
              </div>
            </section>
          )}

        </div>

        <div className="all">
          <h2>The twelve core decisions</h2>
          <p className="why">Choose any line to open it.</p>
          <ul className="rows">{core.map(row)}</ul>

          <h2 className="list-title">Smaller details</h2>
          <p className="why">These appear only when they matter to this project.</p>
          {r.packs.filter((p) => p.relevant).map((p) => (
            <details key={p.id} className="pack">
              <summary>
                <b>{p.name}</b>{" "}
                <span className="why">{p.open ? `${r.decisions.filter((x) => x.pack === p.id && x.status !== "Confirmed").length} open, because of ${p.because}` : "Closed by you"}</span>
              </summary>
              <button type="button" className="link" onClick={() => togglePack(p.id)}>{p.open ? "This does not apply, close it" : "Open it again"}</button>
              {p.open && <ul className="rows">{r.decisions.filter((x) => x.pack === p.id).map(row)}</ul>}
            </details>
          ))}
        </div>
      </div>
    </>
  );
}
