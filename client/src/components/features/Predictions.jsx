
import { useMemo, useState } from "react";
import { api } from "../../services/api";
import { useAuth } from "../../context/AuthContext";

const buckets = [
  { value: "RUNS_0_5", label: "0–5 runs" },
  { value: "RUNS_6_10", label: "6–10 runs" },
  { value: "RUNS_11_PLUS", label: "11+ runs" },
];

export default function Predictions({ matchId, inningsNumber, balls }) {
  const { user } = useAuth();
  const [bucket, setBucket] = useState("RUNS_6_10");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const overNumber = useMemo(() => {
    if (!balls.length) return 1;

    const latestOver = Math.max(
      ...balls.map((ball) => ball.overNumber)
    );

    // Database overNumber is zero-based; API overNumber is one-based.
    // Predict the over after the currently active/latest over.
    return latestOver + 2;
  }, [balls]);

  const submit = async () => {
    if (!user) {
      setError("Please sign in to submit a prediction.");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");

    try {
      await api(`/matches/${matchId}/predictions`, {
        method: "POST",
        body: JSON.stringify({
          inningsNumber,
          overNumber,
          bucket,
        }),
      });

      setMessage(`Prediction submitted for over ${overNumber}.`);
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
              setMessage("");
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
