/** The client's message, cut at every proof boundary. Each proof phrase is a button that crosses it out. */
export default function RequestText({ text, points, struck, unread, active, onToggle }) {
  const spans = [
    ...points.map((p) => ({ ...p, type: p.status })),
    ...struck.map(([start, end]) => ({ start, end, type: "Struck" })),
  ];
  const outer = spans
    .filter((s, i) => !spans.some((o, j) => j !== i && o.start <= s.start && o.end >= s.end &&
      (o.end - o.start > s.end - s.start || (o.type === "Struck" && s.type !== "Struck") || (o.type === s.type && j < i))))
    .sort((a, b) => a.start - b.start);

  const out = [];
  let at = 0;
  const plain = (from, to) => {
    let pos = from;
    for (const u of unread.filter((u) => u.start < to && u.end > from)) {
      const a = Math.max(u.start, pos), b = Math.min(u.end, to);
      if (a > pos) out.push(text.slice(pos, a));
      out.push(<span key={`u${a}`} className="unread" title="No decision uses this sentence">{text.slice(a, b)}</span>);
      pos = b;
    }
    if (pos < to) out.push(text.slice(pos, to));
  };

  for (const s of outer) {
    const start = Math.max(s.start, at);
    if (start >= s.end) continue;
    plain(at, start);
    const phrase = text.slice(start, s.end);
    const isStruck = s.type === "Struck";
    const lit = active && points.some((p) => p.decision === active && p.start < s.end && p.end > s.start);
    // Punctuation stays on the same line as the phrase before it.
    const tail = text.slice(s.end).match(/^[.,;:!?)]+/)?.[0] ?? "";
    out.push(
      <span key={start} className="keep"><button
        type="button"
        className={`proof ${s.type.toLowerCase()} ${lit ? "lit" : ""}`}
        aria-pressed={isStruck}
        aria-label={isStruck ? `Put back “${phrase}”` : `${s.type}: “${phrase}”. Cross it out`}
        title={isStruck ? "Click to put it back" : "Click to cross it out"}
        onClick={() => onToggle([s.start, s.end], isStruck)}
      >
        {phrase}
      </button>{tail}</span>,
    );
    at = s.end + tail.length;
  }
  plain(at, text.length);
  return <p className="request">{out}</p>;
}
