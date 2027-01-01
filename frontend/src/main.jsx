import { Component, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import ClientPage from "./ClientPage.jsx";
import { keysFromLink } from "./link.js";
import * as storage from "./storage.js";
import "./styles.css";

// If anything fails to draw, the visitor gets a way out instead of an empty page.
class Recover extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  restart = () => {
    const draft = storage.load()?.draft;
    storage.clear();
    if (draft) storage.save({ draft });
    location.reload();
  };
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="wrap recover" role="alert">
        <h1>This page could not open your saved review</h1>
        <p>The client's message is safe. Your answers will be cleared.</p>
        <button type="button" className="main" onClick={this.restart}>Start the review again</button>
      </main>
    );
  }
}

// The same address serves two people: the builder, and a client who opened a link with questions.
function Root() {
  const [keys, setKeys] = useState(keysFromLink);
  useEffect(() => {
    const change = () => setKeys(keysFromLink());
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);
  return keys ? <ClientPage key={keys.join()} keys={keys} /> : <App />;
}

createRoot(document.getElementById("root")).render(<Recover><Root /></Recover>);
