
import { useState } from "react";
import { Activity, Send } from "lucide-react";
import { api } from "../../services/api";
import { useAuth } from "../../context/auth-context";

export default function AdminSimulation({ matchId, inningsId }) {
  const { user } = useAuth();

  const [batter, setBatter] = useState("Rohit Sharma");
  const [bowler, setBowler] = useState("Mitchell Starc");
  const [runs, setRuns] = useState("0");
  const [extras, setExtras] = useState("0");
  const [isWicket, setIsWicket] = useState(false);
  const [extraType, setExtraType] = useState("");
  const [dismissalType, setDismissalType] = useState("BOWLED");
  const [dismissedEnd, setDismissedEnd] = useState("STRIKER");
  const [nonBatExtraType, setNonBatExtraType] = useState("");
  const [boundary, setBoundary] = useState(false);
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
          isLegal: !["WIDE", "NO_BALL"].includes(extraType),
          extraType: extraType || null,
          dismissalType: isWicket ? dismissalType : null,
          dismissedEnd: isWicket && dismissalType === "RUN_OUT" ? dismissedEnd : undefined,
          nonBatExtraType: extraType === "NO_BALL" && Number(extras) > 1 ? nonBatExtraType || null : null,
          boundary,
        }),
      });

      setMessage("Delivery recorded and broadcast successfully.");
      setRuns("0");
      setExtras("0");
      setIsWicket(false);
      setExtraType("");
      setNonBatExtraType("");
      setBoundary(false);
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

        <label>Extra type
          <select value={extraType} onChange={e => {
            setExtraType(e.target.value); setExtras(e.target.value ? "1" : "0");
          }}>
            <option value="">None</option>
            {["WIDE", "NO_BALL", "BYE", "LEG_BYE"].map(v => <option key={v} value={v}>{v.replaceAll("_", " ")}</option>)}
          </select>
        </label>
        {isWicket && <label>Dismissal
          <select value={dismissalType} onChange={e => setDismissalType(e.target.value)}>
            {["BOWLED", "CAUGHT", "LBW", "STUMPED", "RUN_OUT", "HIT_WICKET"].map(v =>
              <option key={v} value={v}>{v.replaceAll("_", " ")}</option>)}
          </select>
        </label>}
        {isWicket && dismissalType === "RUN_OUT" && <label>Dismissed end
          <select value={dismissedEnd} onChange={e => setDismissedEnd(e.target.value)}>
            <option value="STRIKER">Striker</option><option value="NON_STRIKER">Non-striker</option>
          </select>
        </label>}
        {extraType === "NO_BALL" && Number(extras) > 1 && <label>Additional extras
          <select value={nonBatExtraType} onChange={e => setNonBatExtraType(e.target.value)}>
            <option value="">Select type</option><option value="BYE">Byes</option><option value="LEG_BYE">Leg-byes</option>
          </select>
        </label>}
        <label className="simulation-checkbox"><input type="checkbox" checked={boundary}
          onChange={e => setBoundary(e.target.checked)} /> Boundary</label>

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
