
import { useEffect, useState } from "react";
import { MessageSquareText } from "lucide-react";
import { api } from "../../services/api";
import LoadingPanel from "../layout/LoadingPanel";

export default function Commentary({ matchId }) {
  const [commentary, setCommentary] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    let timer;

    const loadCommentary = async () => {
      let delay = 30000;
      try {
        const data = await api(`/matches/${matchId}/commentary`);

        if (active) {
          const rows = data.commentary || [];
          setCommentary(rows);
          setError("");
          if (rows.some(row => row.status === "PENDING" || row.status === "PROCESSING")) delay = 10000;
        }
      } catch (err) {
        if (active) setError(err.message || "Commentary is temporarily unavailable.");
      } finally {
        if (active) {
          setLoading(false);
          timer = setTimeout(loadCommentary, delay);
        }
      }
    };

    loadCommentary();


    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [matchId, retry]);

  return (
    <section className="panel commentary-panel">
      <div className="panel-heading">
        <div>
          <span className="section-kicker">MATCH NARRATIVE</span>
          <h3><MessageSquareText size={18} /> Live commentary</h3>
        </div>
        <span className="commentary-live">UPDATING</span>
      </div>

      {loading ? (
        <LoadingPanel label="Loading commentary…" />
      ) : error ? (
        <div className="error-state" role="alert">{error} <button type="button" onClick={() => setRetry(n => n + 1)}>Try again</button></div>
      ) : commentary.length === 0 ? (
        <p className="state-message">Commentary will appear after deliveries.</p>
      ) : (
        <div className="commentary-list">
          {[...commentary].reverse().map((item) => (
            <article className="commentary-item" key={item.id}>
              <div className="commentary-ball">
                {item.ball.overNumber}.{item.ball.ballNumber}
              </div>

              <div className="commentary-content">
                <span className="commentary-status">
                  {item.status === "GENERATED" ? "AI commentary" : item.status === "FAILED" ? "Unavailable" : item.errorCode ? "Retry scheduled" : "Generating"}
                </span>
                <p>{item.text || (item.status === "FAILED" ? "Commentary generation failed." : item.errorCode ? "AI commentary is delayed. A retry is scheduled." : "Awaiting AI commentary.")}</p>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
