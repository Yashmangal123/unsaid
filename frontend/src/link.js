// A client link carries only the names of the questions. The part after # never reaches the server's logs.
const MARK = "#ask=";

export const clientLink = (keys) => `${location.origin}${location.pathname}${MARK}${keys.join(",")}`;

export const keysFromLink = () =>
  location.hash.startsWith(MARK) ? decodeURIComponent(location.hash.slice(MARK.length)).split(",").filter(Boolean) : null;

export const withLink = (message, keys) => `${message}\n\nOr tap your answers here:\n${clientLink(keys)}`;
