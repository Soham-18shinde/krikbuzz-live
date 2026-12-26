import { getTeamFlag } from "../../utils/teamFlag";

export default function Scoreboard({ match, card }) {
  if (!match) return null;
  const innings = card?.innings || match.innings.at(-1);
  const runs = card?.total ?? innings?.runs ?? 0;
  const wickets = card?.wickets ?? innings?.wickets ?? 0;
  const balls = innings?.legalBalls ?? 0;
  const overs = card?.overs ?? `${Math.floor(balls / 6)}.${balls % 6}`;
  const rate = card?.runRate ?? (balls ? (runs * 6 / balls).toFixed(2) : "—");
  const batting = card?.current ? [card.current.striker, card.current.nonStriker].map(name =>
    card.batting.find(b => b.name === name) || { name, runs: 0, balls: 0, strikeRate: "—" }) : [];
  const bowler = card?.current && card.bowling.find(b => b.name === card.current.bowler);
  return <section className="broadcast-sheet">
    <div className="broadcast-sheet-top"><span className="sheet-live"><i /> {match.status === "LIVE" ? "Live coverage" : match.status}</span>
      <span>{match.venue || "International cricket"}</span></div>
    <div className="broadcast-sheet-score">
      <div className="sheet-team">{getTeamFlag(match.teamA)}<span>{match.teamA}</span></div>
      <div className="sheet-score"><strong>{runs}<small>/{wickets}</small></strong>
        <span>{innings?.battingTeam || "Awaiting innings"} · {overs} overs</span></div>
      <div className="sheet-team">{getTeamFlag(match.teamB)}<span>{match.teamB}</span></div>
    </div>
    <div className="sheet-score-meta"><span>Run rate <b>{rate}</b></span>
      {card?.target && <span>Target <b>{card.target}</b></span>}
      {card?.requiredRunRate && <span>Required rate <b>{card.requiredRunRate}</b></span>}
      {card?.result && <span>{card.result}</span>}</div>
    {batting.length > 0 && <div className="sheet-players">
      <div><h3>At the crease</h3>{batting.map((b, i) => <div className="player-line" key={b.name}>
        <span>{b.name}{i === 0 && <b className="strike-mark" title="On strike"> ●</b>}</span>
        <strong>{b.runs} <small>({b.balls})</small></strong>
        <small className="player-detail">4s {b.fours ?? 0} · 6s {b.sixes ?? 0} · SR {b.strikeRate}</small>
      </div>)}</div>
      <div><h3>Bowling</h3><div className="player-line"><span>{card.current.bowler}</span>
        <strong>{bowler ? `${bowler.wickets}/${bowler.runs}` : "0/0"}</strong></div>
        <small>{bowler?.overs || "0.0"} overs · Maidens {bowler?.maidens || 0} · Economy {bowler?.economy || "—"} · Wd {bowler?.wides || 0} · NB {bowler?.noBalls || 0}</small></div>
      {card.current.partnership && <div className="current-partnership">Partnership <b>{card.current.partnership.runs}</b> from {card.current.partnership.balls} balls</div>}
    </div>}
  </section>;
}
