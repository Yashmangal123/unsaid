import { useState } from "react";

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers and insecure pages: copy through a hidden box.
    const box = document.createElement("textarea");
    box.value = text;
    box.style.position = "fixed";
    box.style.opacity = "0";
    document.body.append(box);
    box.select();
    const ok = document.execCommand("copy");
    box.remove();
    return ok;
  }
}

export default function CopyButton({ text, children, onCopied, className = "" }) {
  const [state, setState] = useState("");
  const click = async () => {
    const ok = await copy(text);
    setState(ok ? "Copied" : "Could not copy. Select the text instead.");
    if (ok) onCopied?.();
    setTimeout(() => setState(""), 2000);
  };
  return <button type="button" className={className} onClick={click} disabled={!text}><span aria-live="polite">{state || children}</span></button>;
}
