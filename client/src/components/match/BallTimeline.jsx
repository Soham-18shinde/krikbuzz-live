
import { Activity, CircleDot } from "lucide-react";

export default function BallTimeline({ balls = [], loading, lastSeq }) {
  const recentBalls = [...balls].slice(-18).reverse();

  const getTotal = (ball) => (ball.runs || 0) + (ball.extras || 0);

  const getBallLabel = (ball) => {
    if (ball.isWicket) return "W";

    const total = getTotal(ball);
    if (total === 0) return "·";
    return total;
  };

  const getBallClass = (ball) => {
    if (ball.isWicket) return "wicket";

    const total = getTotal(ball);

    if (total === 6) return "six";
    if (total === 4) return "four";
    if (total === 0) return "dot";

    return "normal";
  };

  const groupedOvers = recentBalls.reduce((groups, ball) => {
    const over = ball.overNumber;
    const existing = groups.find((group) => group.over === over);

    if (existing) {
      existing.balls.push(ball);
    } else {
      groups.push({ over, balls: [ball] });
    }

    return groups;
  }, []);

  return (
    <section className="panel timeline-panel timeline-broadcast">
      <div className="timeline-broadcast-heading">
        <div>
          <span className="section-kicker">THE OVER BY OVER STORY</span>
          <h3>Recent deliveries</h3>
          <p>Every ball. Every turning point.</p>
        </div>

        <div className="timeline-header-meta">
          <span className="timeline-sequence">
            SEQUENCE {lastSeq ?? 0}
          </span>

          <span className="timeline-live-indicator">
            <i />
            LIVE FEED
          </span>
        </div>
      </div>

      {loading ? (
        <div className="timeline-empty">
          <Activity size={19} />
          <span>Fetching the latest deliveries...</span>
        </div>
      ) : balls.length === 0 ? (
        <div className="timeline-empty">
          <CircleDot size={19} />
          <span>Waiting for the first delivery.</span>
        </div>
      ) : (
        <>
          <div className="timeline-over-groups">
            {groupedOvers.map((group) => (
              <div className="timeline-over-group" key={group.over}>
                <div className="timeline-over-heading">
                  <span>OVER {group.over + 1}</span>
                  <span>{group.balls.length} BALLS</span>
                </div>

                <div className="timeline-over-balls">
                  {group.balls.map((ball) => (
                    <div
                      className="timeline-delivery"
                      key={ball.id}
                      title={`Sequence ${ball.seq}: ${getTotal(ball)} runs`}
                    >
                      <span
                        className={`timeline-delivery-result ${getBallClass(ball)}`}
                      >
                        {getBallLabel(ball)}
                      </span>

                      <small>
                        {ball.overNumber}.{ball.ballNumber}
                      </small>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="timeline-legend">
            <span><i className="legend-dot" /> Dot</span>
            <span><i className="legend-four" /> Four</span>
            <span><i className="legend-six" /> Six</span>
            <span><i className="legend-wicket" /> Wicket</span>
          </div>

          <div className="timeline-bottom-note">
            <span>Showing latest {recentBalls.length} deliveries</span>
            <span>{balls.length} total deliveries received</span>
          </div>
        </>
      )}
    </section>
  );
}
