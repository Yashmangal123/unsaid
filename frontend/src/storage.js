// Work is kept in this browser only, because a client may take days to reply.
// Change the number whenever the shape of a saved review changes.
const KEY = "unsaid-v3";
const OLD_KEY = "unsaid-v2";

export function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && typeof saved.draft === "string") return saved;
    // A review saved by an older version may not fit this page, so only the client's message is kept.
    const old = JSON.parse(localStorage.getItem(OLD_KEY));
    return old && typeof old.draft === "string" ? { draft: old.draft } : null;
  } catch {
    return null;
  }
}

export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Private windows can refuse storage. The page still works without it.
  }
}

export function clear() {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(OLD_KEY);
  } catch {
    // Nothing was stored.
  }
}
