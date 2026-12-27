import { getTeamFlag } from "../../utils/teamFlag";

export default function Scoreboard({ match, card }) {
  if (!match) return null;
  const innings = card?.innings || match.innings.at(-1);
  const runs = card?.total ?? innings?.runs ?? 0;
  const wickets = card?.wickets ?? innings?.wickets ?? 0;
  const balls = innings?.legalBalls ?? 0;
  const overs = card?.overs ?? `${Math.floor(balls / 6)}.${balls % 6}`;
  const rate = card?.runRate ?? (balls ? (runs * 6 / balls).toFixed(2) : "—");
  const batting = card?.current ? [card.current.striker, card.current.nonStriker]
    .map(name => card.batting.find(b => b.name === name)).filter(Boolean) : [];
  const bowler = card?.current && card.bowling.find(b => b.name === card.current.bowler);

  return <section className="scoreboard">
    <div className="scoreboard-bar">
      <span className="status-pill"><i />{match.status === "LIVE" ? "Live coverage" : match.status}</span>
      <span>{match.venue || "International cricket"}</span>
    </div>
    <div className="scoreboard-main">
      <div className="scoreboard-team"><span className="flag-frame">{getTeamFlag(match.teamA)}</span>
        <strong>{match.teamA}</strong></div>
      <div className="scoreboard-total">
        <span>{innings?.battingTeam || "Awaiting innings"} batting</span>
        <strong>{runs}<small>/{wickets}</small></strong>
        <span>{overs} overs</span>
      </div>
      <div className="scoreboard-team"><span className="flag-frame">{getTeamFlag(match.teamB)}</span>
        <strong>{match.teamB}</strong></div>
    </div>
    <div className="scoreboard-metrics">
      <span>Run rate <b>{rate}</b></span>
      {card?.target && <span>Target <b>{card.target}</b></span>}
      {card?.requiredRunRate && <span>Required rate <b>{card.requiredRunRate}</b></span>}
      {card?.result && <span>{card.result}</span>}
    </div>
    {batting.length > 0 && <div className="crease-grid">
      <div className="crease-block">
        <div className="crease-heading"><h3>At the crease</h3><span>R · B</span></div>
        {batting.map((b, i) => <div className="crease-row" key={b.id}>
          <span>{b.name}{i === 0 && <small className="on-strike"> On strike</small>}</span>
          <b>{b.runs} <small>({b.balls})</small></b>
          <span className="crease-detail">4s {b.fours} · 6s {b.sixes} · SR {b.strikeRate}</span>
        </div>)}
      </div>
      <div className="crease-block">
        <div className="crease-heading"><h3>Bowling</h3><span>W · R</span></div>
        <div className="crease-row"><span>{card.current.bowler}</span>
          <b>{bowler ? `${bowler.wickets}/${bowler.runs}` : "0/0"}</b>
          <span className="crease-detail">{bowler?.overs || "0.0"} overs · Econ {bowler?.economy || "—"} · M {bowler?.maidens || 0}</span>
        </div>
        {card.current.partnership && <div className="partnership-line">Partnership <b>{card.current.partnership.runs}</b> / {card.current.partnership.balls} balls</div>}
      </div>
    </div>}
  </section>;
}
