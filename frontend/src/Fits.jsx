/** The opening card: one message, and two different projects that both follow it. */
export const fitsText = (n) => `${n === 1 ? "1 project fits" : `At least ${n.toLocaleString("en")} different projects fit`} this message`;

export default function Fits({ r, onStart, headingRef }) {
  return (
    <section className="card fits">
      <h2 tabIndex={-1} ref={headingRef}>{fitsText(r.fits)}</h2>
      <p className="heard">Both of these builders followed it.</p>
      <div className="table">
        <table>
          <thead><tr><td /><th scope="col">Builder A</th><th scope="col">Builder B</th></tr></thead>
          <tbody>
            {r.builders.map((b) => <tr key={b.id}><th scope="row">{b.label}</th><td>{b.a}</td><td>{b.b}</td></tr>)}
          </tbody>
        </table>
      </div>
      <div className="choices"><button type="button" className="big-choice" onClick={onStart}>Close the gaps</button></div>
      <details className="how"><summary>How this is counted</summary><p>The possible answers to each open decision, multiplied together.</p></details>
    </section>
  );
}
