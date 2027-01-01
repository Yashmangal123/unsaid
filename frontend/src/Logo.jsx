/** A speech bubble: one half said, the other half still open. */
export default function Logo({ onClick }) {
  return (
    <h1 className="logo">
      <button type="button" aria-label="Unsaid, home" onClick={onClick}>
      <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
        <path d="M15 4H8a5 5 0 0 0-5 5v11a5 5 0 0 0 5 5v5l7-5z" fill="currentColor" />
        <path d="M19 5.3h5A3.7 3.7 0 0 1 27.700 9v11a3.700 3.700 0 0 1-3.700 3.700h-5" fill="none" stroke="currentColor" strokeWidth="2.600" strokeDasharray="3.600 2.900" />
      </svg>
      Unsaid
      </button>
    </h1>
  );
}
