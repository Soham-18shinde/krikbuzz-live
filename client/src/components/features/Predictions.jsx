
import { useMemo, useState } from "react";
import { api } from "../../services/api";
import { useAuth } from "../../context/auth-context";

const buckets = [
  { value: "0-5", label: "0–5 runs" },
  { value: "6-10", label: "6–10 runs" },
  { value: "11+", label: "11+ runs" },
];

export default function Predictions({ matchId, inningsNumber, inningsId, balls }) {
  const { user } = useAuth();
  const [bucket, setBucket] = useState("6-10");
  const [loading, setLoading] = useState(false);
  const [submission, setSubmission] = useState(null);
  const [error, setError] = useState("");

  const overNumber = useMemo(() => {
    const legal = balls.filter(b => b.inningsId === inningsId && b.isLegal).length;
    const started = balls.some(b => b.inningsId === inningsId && b.overNumber === Math.floor(legal / 6));
    return Math.floor(legal / 6) + (started ? 2 : 1);
  }, [balls, inningsId]);
  const submitted = submission?.inningsId === inningsId && submission?.overNumber === overNumber;
  const message = submitted ? `Prediction submitted for over ${overNumber}.` : "";

  const submit = async () => {
    if (!user) {
      setError("Please sign in to submit a prediction.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      await api(`/matches/${matchId}/predictions`, {
        method: "POST",
        body: JSON.stringify({
          innings: inningsNumber,
          over: overNumber,
          bucket,
        }),
      });

      setSubmission({ inningsId, overNumber });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="feature-card">
      <div className="feature-heading">
        <div>
          <span className="feature-eyebrow">FAN PREDICTIONS</span>
          <h2>Predict the next over</h2>
        </div>
        <span className="prediction-points">10 PTS</span>
      </div>

      <p className="feature-description">
        Select the total runs you expect in over {overNumber}.
      </p>

      <div className="prediction-options">
        {buckets.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`prediction-option ${
              bucket === option.value ? "selected" : ""
            }`}
            onClick={() => {
              setBucket(option.value);
            }}
          >
            {option.label}
          </button>
        ))}
      </div>

      <button
        className="prediction-submit"
        onClick={submit}
        disabled={!user || loading || !!message}
      >
        {!user
          ? "Sign in to predict"
          : loading
            ? "Submitting..."
            : message
              ? "Prediction submitted"
              : "Submit prediction"}
      </button>

      {message && <p className="success-message">{message}</p>}
      {error && <p className="error-message">{error}</p>}

      <p className="prediction-rules">
        Exact: 10 points · Adjacent: 3 points · Incorrect: 0 points
      </p>
    </section>
  );
}
