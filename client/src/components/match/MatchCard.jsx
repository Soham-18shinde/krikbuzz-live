import { ArrowUpRight, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { getTeamFlag } from "../../utils/teamFlag";

export default function MatchCard({ match }) {
  const innings = match.innings?.at(-1);
  return <Link to={`/match/${match.id}`} className="fixture-card">
    <div className="fixture-card-top"><span className={`fixture-status ${match.status.toLowerCase()}`}>{match.status}</span>
      <span><MapPin size={13} /> {match.venue || "International cricket"}</span></div>
    <div className="fixture-card-body"><div className="fixture-teams">
      <span>{getTeamFlag(match.teamA)} <b>{match.teamA}</b></span>
      <span>{getTeamFlag(match.teamB)} <b>{match.teamB}</b></span>
    </div><div className="fixture-score">{innings ? <><strong>{innings.runs}/{innings.wickets}</strong>
      <small>{Math.floor(innings.legalBalls / 6)}.{innings.legalBalls % 6} overs</small></> : <small>Score unavailable</small>}</div></div>
    <div className="fixture-card-bottom">Match centre <ArrowUpRight size={15} /></div>
  </Link>;
}
