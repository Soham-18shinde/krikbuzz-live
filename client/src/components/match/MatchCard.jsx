
import { ArrowUpRight, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { getTeamFlag } from "../../utils/teamFlag";

export default function MatchCard({ match }) {
  const innings = match.innings || [];
  const latestInnings = innings.at(-1);

  return (
    <Link to={`/match/${match.id}`} className="home-v2-match-row">
      <div className="home-v2-row-status">
        <span className={`home-v2-status-tag ${match.status.toLowerCase()}`}>
          {match.status === "LIVE" && <span className="live-dot" />}
          {match.status}
        </span>
        <span className="home-v2-row-venue">
          <MapPin size={12} />
          {match.venue || "International Cricket"}
        </span>
      </div>

      <div className="home-v2-row-teams">
        <div className="home-v2-row-team">
          <span>{getTeamFlag(match.teamA)}</span>
          <strong>{match.teamA}</strong>
        </div>
        <span className="home-v2-row-vs">v</span>
        <div className="home-v2-row-team">
          <span>{getTeamFlag(match.teamB)}</span>
          <strong>{match.teamB}</strong>
        </div>
      </div>

      <div className="home-v2-row-score">
        {latestInnings ? (
          <>
            <strong>
              {latestInnings.runs}/{latestInnings.wickets}
            </strong>
            <span>
              {Math.floor(latestInnings.legalBalls / 6)}.
              {latestInnings.legalBalls % 6} overs
            </span>
          </>
        ) : (
          <span className="home-v2-no-score">Score not available</span>
        )}
      </div>

      <span className="home-v2-row-action" aria-hidden="true">
        <ArrowUpRight size={17} />
      </span>
    </Link>
  );
}
