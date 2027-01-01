/** The opening card: one message, and two different projects that both follow it. */
export const fitsText = (n) => `${n === 1 ? "1 project fits" : `At least ${n.toLocaleString("en")} different projects fit`} this message`;

export default function Fits({ r, onStart, headingRef }) {
  return (
    <section className="card fits">
      <h2 tabIndex={-1} ref={headingRef}>{fitsText(r.fits)}</h2>
      <p className="heard">Two builders could both follow it and deliver this:</p>
      <div className="table">
        <table>
          <thead><tr><td /><th scope="col">Builder A</th><th scope="col">Builder B</th></tr></thead>
          <tbody>
            {r.builders.map((b) => <tr key={b.id}><th scope="row">{b.label}</th><td>{b.a}</td><td>{b.b}</td></tr>)}
          </tbody>
        </table>
      </div>
      <p className="reason">Neither asked. At least one of them will be told the work is wrong.</p>
      <div className="choices"><button type="button" className="big-choice" onClick={onStart}>Close the gaps</button></div>
      <p className="why">Counted by multiplying the answers Unsaid offers for each open core decision. The real number is higher.</p>
    </section>
  );
}
