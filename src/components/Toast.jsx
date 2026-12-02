export function Toast({ message, isError = false }) {
  return (
    <div
      className={`toast ${message ? 'show' : ''}`}
      style={{ background: isError ? '#b91c1c' : '#16a34a' }}
    >
      {message}
    </div>
  );
}
