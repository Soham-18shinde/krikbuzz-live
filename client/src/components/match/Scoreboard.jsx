
import { MapPin, Activity } from "lucide-react";
import { getTeamFlag } from "../../utils/teamFlag";

export default function Scoreboard({ match }) {
  if (!match) return null;

  const innings = match.innings || [];
  const current = innings.at(-1);

  const overs = current
    ? `${Math.floor(current.legalBalls / 6)}.${current.legalBalls % 6}`
    : "0.0";

  const runRate =
    current?.legalBalls > 0
      ? ((current.runs / current.legalBalls) * 6).toFixed(2)
      : "0.00";

  return (
    <section className="scoreboard scoreboard-broadcast">
      <div className="broadcast-topline">
        <div className="broadcast-match-type">
          <span className="broadcast-ball-icon">K</span>
          <span>MATCH CENTRE</span>
          <span className="broadcast-divider">/</span>
          <span>{match.status === "LIVE" ? "LIVE COVERAGE" : match.status}</span>
        </div>

        <span className={`broadcast-live-status ${match.status?.toLowerCase()}`}>
          {match.status === "LIVE" && <i />}
          {match.status}
        </span>
      </div>

      <div className="broadcast-venue">
        <MapPin size={13} />
        {match.venue || "Cricket Ground"}
      </div>

      <div className="broadcast-teams">
        <div className="broadcast-team">
          <span className="broadcast-flag">
            {getTeamFlag(match.teamA)}
          </span>
          <div>
            <span className="broadcast-team-label">HOME</span>
            <h2>{match.teamA}</h2>
          </div>
        </div>

        <span className="broadcast-vs">VS</span>

        <div className="broadcast-team broadcast-team-right">
          <div>
            <span className="broadcast-team-label">AWAY</span>
            <h2>{match.teamB}</h2>
          </div>
          <span className="broadcast-flag">
            {getTeamFlag(match.teamB)}
          </span>
        </div>
      </div>

      {current ? (
        <>
          <div className="broadcast-score-area">
            <div className="broadcast-score-main">
              <span className="broadcast-innings-label">
                INNINGS {current.number} · BATTING
              </span>

              <div className="broadcast-batting-team">
                {getTeamFlag(current.battingTeam)}
                <span>{current.battingTeam}</span>
              </div>

              <div className="broadcast-score">
                <strong>{current.runs}</strong>
                <span>/ {current.wickets}</span>
              </div>

              <div className="broadcast-overs">
                OVERS <strong>{overs}</strong>
              </div>
            </div>

            <div className="broadcast-stats">
              <div>
                <span>RUN RATE</span>
                <strong>{runRate}</strong>
              </div>
              <div>
                <span>LEGAL BALLS</span>
                <strong>{current.legalBalls}</strong>
              </div>
              <div>
                <span>WICKETS</span>
                <strong>{current.wickets}</strong>
              </div>
            </div>
          </div>

          <div className="broadcast-innings-history">
            <span className="broadcast-history-label">INNINGS SUMMARY</span>

            {innings.map((item) => (
              <div className="broadcast-history-row" key={item.number}>
                <span>
                  {getTeamFlag(item.battingTeam)} {item.battingTeam}
                </span>
                <strong>{item.runs}/{item.wickets}</strong>
                <small>
                  {Math.floor(item.legalBalls / 6)}.
                  {item.legalBalls % 6} overs
                </small>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="broadcast-no-score">
          <Activity size={20} />
          <span>Waiting for the first delivery</span>
        </div>
      )}
    </section>
  );
}
