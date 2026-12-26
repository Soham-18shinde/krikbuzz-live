
import { useState } from "react";
import { Activity, Send } from "lucide-react";
import { api } from "../../services/api";
import { useAuth } from "../../context/AuthContext";

export default function AdminSimulation({ matchId, inningsId, balls = [] }) {
  const { user } = useAuth();

  const [batter, setBatter] = useState("Rohit Sharma");
  const [bowler, setBowler] = useState("Mitchell Starc");
  const [runs, setRuns] = useState("0");
  const [extras, setExtras] = useState("0");
  const [isWicket, setIsWicket] = useState(false);
  const [isLegal, setIsLegal] = useState(true);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  if (user?.role !== "ADMIN") return null;

  const submitDelivery = async (event) => {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    setError("");

    try {
      await api(`/matches/${matchId}/simulate`, {
        method: "POST",
        body: JSON.stringify({
          inningsId,
          batter: batter.trim(),
          bowler: bowler.trim(),
          runs: Number(runs),
          extras: Number(extras),
          isWicket,
          isLegal,
        }),
      });

      setMessage("Delivery recorded and broadcast successfully.");
      setRuns("0");
      setExtras("0");
      setIsWicket(false);
      setIsLegal(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="feature-card admin-simulation">
      <div className="feature-heading">
        <div>
          <span className="feature-eyebrow">MATCH CONTROL</span>
          <h2>Admin Simulation</h2>
        </div>
        <Activity size={21} />
      </div>

      <form onSubmit={submitDelivery} className="simulation-form">
        <label>
          Batter
          <input
            value={batter}
            onChange={(e) => setBatter(e.target.value)}
            required
          />
        </label>

        <label>
          Bowler
          <input
            value={bowler}
            onChange={(e) => setBowler(e.target.value)}
            required
          />
        </label>

        <div className="simulation-fields">
          <label>
            Runs
            <select value={runs} onChange={(e) => setRuns(e.target.value)}>
              {[0, 1, 2, 3, 4, 5, 6].map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </label>

          <label>
            Extras
            <select value={extras} onChange={(e) => setExtras(e.target.value)}>
              {[0, 1, 2, 3, 4, 5].map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </label>
        </div>

        <label className="simulation-checkbox">
          <input
            type="checkbox"
            checked={isWicket}
            onChange={(e) => setIsWicket(e.target.checked)}
          />
          Wicket
        </label>

        <label className="simulation-checkbox">
          <input
            type="checkbox"
            checked={isLegal}
            onChange={(e) => setIsLegal(e.target.checked)}
          />
          Legal delivery
        </label>

        {message && <p className="success-message">{message}</p>}
        {error && <p className="error-message">{error}</p>}

        <button className="prediction-submit" disabled={loading || !inningsId}>
          <Send size={16} />
          {loading ? "Recording..." : "Simulate Delivery"}
        </button>
      </form>
    </section>
  );
}
