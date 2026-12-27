export default function LoadingPanel({ label = "Loading…" }) {
  return <div className="loading-panel" role="status">
    <span className="loading-label">{label}</span>
    <span className="skeleton-line" aria-hidden="true" />
    <span className="skeleton-line short" aria-hidden="true" />
  </div>;
}
