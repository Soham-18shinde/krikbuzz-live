
import { useEffect, useState } from "react";
import { MessageSquareText } from "lucide-react";
import { api } from "../../services/api";

export default function Commentary({ matchId }) {
  const [commentary, setCommentary] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const loadCommentary = async () => {
      try {
        const data = await api(`/matches/${matchId}/commentary`);

        if (active) {
          setCommentary(data.commentary || []);
        }
      } catch (error) {
        console.error("Commentary fetch failed:", error);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadCommentary();

    const interval = setInterval(loadCommentary, 5000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [matchId]);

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
        <p className="state-message">Loading commentary...</p>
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
                  {item.status}
                </span>
                <p>{item.text}</p>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
