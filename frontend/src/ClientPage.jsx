import { useEffect, useState } from "react";
import { post } from "./api.js";
import CopyButton from "./CopyButton.jsx";

/** What the client sees: tap the answers, then send one line back. No account, and nothing is stored. */
export default function ClientPage({ keys }) {
  const [questions, setQuestions] = useState(null);
  const [error, setError] = useState("");
  const [answers, setAnswers] = useState({}); // question number -> { letter, detail }

  const load = () => {
    setError("");
    post("/api/questions", { keys }).then((d) => setQuestions(d.questions)).catch((e) => setError(e.message));
  };
  useEffect(load, []);

  const set = (i, change) => setAnswers({ ...answers, [i]: { detail: "", ...answers[i], ...change } });
  const option = (i) => questions[i].options.find((o) => o.letter === answers[i]?.letter);
  const line = questions?.map((q, i) => {
    if (!option(i)) return null;
    const detail = option(i).detail ? answers[i].detail.trim() : "";
    return `${i + 1}${answers[i].letter}${detail ? ` ${detail}` : ""}`;
  }).filter(Boolean).join(", ") ?? "";
  const done = questions ? questions.filter((_, i) => option(i)).length : 0;
  const missing = questions ? questions.filter((_, i) => option(i)?.detail && !answers[i].detail.trim()).length : 0;

  return (
    <div className="client">
      <header>
        <div>
          <h1>{questions ? `${questions.length} quick ${questions.length === 1 ? "question" : "questions"} about your project` : "Questions about your project"}</h1>
          <p>Tap your answers, then send the line at the bottom back to your builder.</p>
        </div>
      </header>
      <main>
        {error && <p className="error" role="alert">{error} <button type="button" className="link" onClick={load}>Try again</button></p>}
        {!questions && !error && <p>Loading the questions…</p>}
        {questions?.map((q, i) => (
          <fieldset key={q.key} className="q">
            <legend><span>{i + 1}</span> {q.question}</legend>
            {q.options.map((o) => (
              <label key={o.letter} className={answers[i]?.letter === o.letter ? "on" : ""}>
                <input type="radio" name={`q${i}`} checked={answers[i]?.letter === o.letter} onChange={() => set(i, { letter: o.letter })} />
                {o.text.replace(/\s*\(please.*?\)/, "")}
              </label>
            ))}
            {option(i)?.detail && (
              <div className="q-detail">
                <label htmlFor={`d${i}`}>{(option(i).text.match(/\((please.*?)\)/)?.[1] ?? "please add the detail").replace(/^p/, "P")}</label>
                <input id={`d${i}`} value={answers[i].detail} maxLength={200} onChange={(e) => set(i, { detail: e.target.value })} />
              </div>
            )}
          </fieldset>
        ))}
        {questions && (
          <section className="send" aria-live="polite">
            <p><b>{done === 0 ? "Your reply will appear here" : `${done} of ${questions.length} answered`}</b>{missing > 0 && ` · ${missing} still ${missing === 1 ? "needs" : "need"} a detail`}</p>
            {line && <p className="reply-line">{line}</p>}
            <div className="actions">
              <CopyButton text={line}>Copy my reply</CopyButton>
              {line && navigator.share && <button type="button" className="plain" onClick={() => navigator.share({ text: line }).catch(() => {})}>Share</button>}
            </div>
            <p className="why">Nothing is sent or saved by this page. Skip anything you are not sure about.</p>
          </section>
        )}
      </main>
    </div>
  );
}
