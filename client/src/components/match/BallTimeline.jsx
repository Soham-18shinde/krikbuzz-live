export default function BallTimeline({ balls = [], loading }) {
  const recent = [...balls].slice(-18).reverse();
  const groups = [];
  for (const ball of recent) {
    const key = `${ball.inningsId}:${ball.overNumber}`;
    const last = groups.at(-1);
    if (last?.key === key) last.balls.push(ball);
    else groups.push({ key, over: ball.overNumber, balls: [ball] });
  }
  const outcome = ball => {
    if (ball.isWicket) return ["W", "wicket"];
    if (ball.extraType) {
      const type = { WIDE: "wd", NO_BALL: "nb", BYE: "b", LEG_BYE: "lb" }[ball.extraType] || "ex";
      return [`${ball.extras || ""}${type}`, "extra"];
    }
    if (ball.runs === 4 && ball.boundary) return ["4", "four"];
    if (ball.runs === 6 && ball.boundary) return ["6", "six"];
    return [ball.runs || "·", ball.runs ? "run" : "dot"];
  };
  return <section className="section-panel delivery-panel">
    <div className="section-heading"><div><span className="eyebrow">Ball by ball</span><h2>Recent deliveries</h2></div>
      <span className="subtle-label">Latest first</span></div>
    {loading ? <p className="empty-state">Loading deliveries…</p> : !recent.length ?
      <p className="empty-state">Waiting for the first delivery.</p> :
      <div className="delivery-groups">{groups.map((group, index) => <div className="delivery-group" key={group.key}>
        <span className="over-label">Over <b>{group.over + 1}</b></span>
        <div className="delivery-chips">{group.balls.map((ball, i) => {
          const [label, kind] = outcome(ball);
          return <span key={ball.id} className={`delivery-chip ${kind} ${index === 0 && i === 0 ? "latest" : ""}`}
            title={`Over ${ball.overNumber + 1}, ball ${ball.ballNumber}: ${label}`}>{label}</span>;
        })}</div>
      </div>)}</div>}
    <div className="delivery-key"><span><i className="key-four" /> Boundary</span><span><i className="key-wicket" /> Wicket</span><span><i className="key-extra" /> Extra</span></div>
  </section>;
}
