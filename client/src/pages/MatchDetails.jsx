import { useEffect, useState } from "react";
import { ArrowLeft, Wifi, WifiOff } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import Navbar from "../components/layout/Navbar";
import Scoreboard from "../components/match/Scoreboard";
import BallTimeline from "../components/match/BallTimeline";
import MatchScorecard, { Squads } from "../components/match/MatchScorecard";
import Commentary from "../components/features/Commentary";
import AskKrikbuzz from "../components/features/AskKrikbuzz";
import LiveChat from "../components/features/LiveChat";
import Predictions from "../components/features/Predictions";
import Leaderboard from "../components/features/Leaderboard";
import AdminSimulation from "../components/features/AdminSimulation";
import useLiveMatch from "../hooks/useLiveMatch";
import { api } from "../services/api";

const tabs = ["Summary", "Scorecard", "Commentary", "Squads", "Fan zone"];
export default function MatchDetails() {
  const { matchId } = useParams();
  const [match, setMatch] = useState(null);
  const { balls, connectionStatus, loading: ballsLoading, lastSeq, incomingChat } =
    useLiveMatch(matchId, match?.id === matchId ? match.initialSince ?? 0 : null);
  const [card, setCard] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("Summary");
  const latestBallInnings = balls.at(-1)?.inningsId;
  useEffect(() => {
    let active = true;
    api(`/matches/${matchId}`).then(data => { if (active) { setMatch(data); setError(""); } })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [matchId, latestBallInnings]);
  useEffect(() => {
    let active = true;
    api(`/matches/${matchId}/scorecard`).then(data => { if (active) setCard(data); }).catch(() => {});
    return () => { active = false; };
  }, [matchId, lastSeq]);
  const current = match?.innings?.at(-1);
  const currentBalls = balls.filter(b => match?.innings.some(i => i.id === b.inningsId));
  return <div className="app-shell match-page-v2"><Navbar />
    <main className="match-container match-layout-v2 match-editorial">
      <Link to="/" className="back-link"><ArrowLeft size={16} /> Back to matches</Link>
      {error && <p role="alert" className="error-state">{error}</p>}
      {!match && !error && <p>Loading match centre…</p>}
      {match && <>
        <div className="match-editorial-heading"><div><span className="section-kicker">KRIKBUZZ MATCH CENTRE</span>
          <h1>{match.teamA} <em>vs</em> {match.teamB}</h1></div>
          <span className="connection-status">{connectionStatus === "connected" ? <Wifi size={16} /> : <WifiOff size={16} />}
            {connectionStatus === "connected" ? "Connected" : "Reconnecting"}</span></div>
        <Scoreboard match={match} card={card?.available ? card : null} />
        <nav className="match-tabs" aria-label="Match sections">{tabs.map(t => <button key={t} type="button"
          aria-current={tab === t ? "page" : undefined} onClick={() => setTab(t)}>{t}</button>)}</nav>
        {tab === "Summary" && <div className="match-tab-content">
          <BallTimeline balls={currentBalls} loading={ballsLoading} />
          <div className="match-insights-grid"><Commentary matchId={matchId} /><AskKrikbuzz matchId={matchId} /></div>
        </div>}
        {tab === "Scorecard" && <MatchScorecard match={match} lastSeq={lastSeq} />}
        {tab === "Commentary" && <Commentary matchId={matchId} />}
        {tab === "Squads" && <Squads squad={match.squad} />}
        {tab === "Fan zone" && <div className="match-tab-content">
          <div className="fan-zone-grid"><Predictions matchId={matchId} inningsNumber={current?.number ?? 1} inningsId={current?.id} balls={currentBalls} />
            <Leaderboard matchId={matchId} /></div>
          <LiveChat matchId={matchId} incomingChat={incomingChat} connectionStatus={connectionStatus} />
          <AskKrikbuzz matchId={matchId} />
          <AdminSimulation matchId={matchId} inningsId={current?.id} />
        </div>}
      </>}
    </main>
    <footer className="footer"><strong>KRIKBUZZ LIVE</strong><span>Built for cricket fans, one ball at a time.</span></footer>
  </div>;
}
