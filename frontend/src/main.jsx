import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import ClientPage from "./ClientPage.jsx";
import { keysFromLink } from "./link.js";
import "./styles.css";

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

createRoot(document.getElementById("root")).render(<Root />);
