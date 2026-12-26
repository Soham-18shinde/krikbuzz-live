
import { useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import { api } from "../../services/api";

export default function Leaderboard({ matchId }) {
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const loadLeaderboard = async () => {
      try {
        const data = await api(`/matches/${matchId}/leaderboard`);
        if (active) setPlayers(data.leaderboard || []);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadLeaderboard();

    const interval = setInterval(loadLeaderboard, 10000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [matchId]);

  return (
    <section className="feature-card">
      <div className="feature-heading">
        <div>
          <span className="feature-eyebrow">FAN ZONE</span>
          <h2>Leaderboard</h2>
        </div>
        <Trophy size={22} />
      </div>

      {loading ? (
        <p>Loading leaderboard...</p>
      ) : error ? (
        <p className="error-message">{error}</p>
      ) : players.length === 0 ? (
        <p>No predictions yet. Be the first to participate!</p>
      ) : (
        <div className="leaderboard-list">
          {players.map((player, index) => (
            <div className="leaderboard-row" key={player.userId}>
              <span className="leaderboard-rank">#{index + 1}</span>
              <div className="leaderboard-player">
                <strong>{player.name}</strong>
                <span>{player.predictions} predictions</span>
              </div>
              <strong className="leaderboard-points">
                {player.points} pts
              </strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
