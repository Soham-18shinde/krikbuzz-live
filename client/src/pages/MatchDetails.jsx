
import { useEffect, useState } from "react";
import { ArrowLeft, Wifi, WifiOff } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import Navbar from "../components/layout/Navbar";
import LoadingPanel from "../components/layout/LoadingPanel";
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
import {
  cachedMatch,
  cachedScorecard,
  savePublicMatch,
  savePublicScorecard,
} from "../services/offline-scorecard";

const tabs = ["Summary", "Scorecard", "Commentary", "Stats", "Squads", "Predictions", "Leaderboard", "Chat", "Ask"];

export default function MatchDetails() {
  const { matchId } = useParams();

  const [loadedMatch, setMatch] = useState(null);
  const match = loadedMatch?.id === matchId ? loadedMatch : null;

  const {
    balls,
    connectionStatus,
    loading: ballsLoading,
    lastSeq,
    incomingChats,
  } = useLiveMatch(
    matchId,
    match?.id === matchId ? match.initialSince ?? 0 : null
  );

  const [loadedCard, setCard] = useState(null);
  const card =
    loadedCard && loadedCard.matchId === matchId ? loadedCard.data : null;

  const [loadError, setError] = useState(null);
  const error =
    loadError && loadError.matchId === matchId ? loadError.message : "";

  const [tab, setTab] = useState("Summary");
  const [offline, setOffline] = useState(false);
  const [connectionEpoch, setConnectionEpoch] = useState(0);

  useEffect(() => {
    const reconnect = () => setConnectionEpoch(value => value + 1);

    window.addEventListener("online", reconnect);
    return () => window.removeEventListener("online", reconnect);
  }, []);

  const latestBallInnings = balls.at(-1)?.inningsId;
  const latestCycle = match?.innings?.at(-1)?.cycle;
  const latestNumber = match?.innings?.at(-1)?.number;

  useEffect(() => {
    let active = true;

    api(`/matches/${matchId}`)
      .then(data => {
        if (active) {
          savePublicMatch(data);
          setMatch(data);
          setError(null);
          setOffline(false);
        }
      })
      .catch(err => {
        if (!active) return;

        const cached = cachedMatch(matchId);

        if (cached && (err instanceof TypeError || !navigator.onLine)) {
          setMatch(cached.data);
          setOffline(true);
          setError(null);
        } else {
          setError({ matchId, message: err.message });
        }
      });

    return () => {
      active = false;
    };
  }, [matchId, latestBallInnings, connectionEpoch]);

  useEffect(() => {
    let active = true;

    api(`/matches/${matchId}/scorecard`)
      .then(data => {
        if (!active) return;

        setCard({ matchId, data });

        if (data.innings) {
          savePublicScorecard(
            matchId,
            data.innings.cycle,
            data.innings.number,
            data
          );
        }
      })
      .catch(err => {
        if (!active || !(err instanceof TypeError || !navigator.onLine)) {
          return;
        }

        const cached = cachedScorecard(
          matchId,
          latestCycle,
          latestNumber
        );

        if (cached) {
          setCard({ matchId, data: cached.data });
        }
      });

    return () => {
      active = false;
    };
  }, [matchId, lastSeq, latestCycle, latestNumber, connectionEpoch]);

  const current = match?.innings?.at(-1);

  const currentBalls = balls.filter(b =>
    match?.innings.some(i => i.id === b.inningsId)
  );

  return <div className="app-shell match-page"><Navbar />
    <main className="page-width match-content">
      <div className="match-breadcrumb"><Link to="/"><ArrowLeft size={15} /> Cricket centre</Link><span>/</span><span>Match centre</span></div>
      <header className="match-title"><div><span className="eyebrow">Match centre</span>
        <h1>{match ? <>{match.teamA} <em>vs</em> {match.teamB}</> : "Match centre"}</h1></div>
        <span className={"connection-badge " + (connectionStatus === "connected" ? "connected" : "")}>
          {connectionStatus === "connected" ? <Wifi size={15} /> : <WifiOff size={15} />}
          {connectionStatus === "connected" ? "Connected" : "Reconnecting"}</span></header>
      {error && <p className="error-state" role="alert">{error}</p>}
      {!match && !error && <LoadingPanel label="Loading match centre…" />}
      {match && <>
        {offline && <p className="notice" role="status">Offline · Showing a saved snapshot. Scores may be stale.</p>}
        <Scoreboard match={match} card={card?.available ? card : null} />
        <nav className="match-navigation" aria-label="Match sections">{tabs.map(t =>
          <button key={t} type="button" aria-current={tab === t ? "page" : undefined} onClick={() => setTab(t)}>{t}</button>)}</nav>
        <div className="match-section">
          {tab === "Summary" && <>
            <div className="match-summary-grid"><div className="summary-main">
              <BallTimeline balls={currentBalls} loading={ballsLoading} />
              <Commentary key={`commentary-${matchId}`} matchId={matchId} />
            </div><aside><AskKrikbuzz key={`ask-${matchId}`} matchId={matchId} /></aside></div>
            <AdminSimulation matchId={matchId} inningsId={current?.id} />
          </>}
          {tab === "Scorecard" && <MatchScorecard key={matchId} match={match} lastSeq={lastSeq} connectionEpoch={connectionEpoch} />}
          {tab === "Commentary" && <Commentary key={matchId} matchId={matchId} />}
          {tab === "Squads" && <Squads squad={match.squad} />}
          {tab === "Stats" && <MatchStats card={card} />}
          {tab === "Predictions" && <Predictions key={matchId} matchId={matchId} inningsNumber={current?.number ?? 1}
            inningsId={current?.id} balls={currentBalls} />}
          {tab === "Leaderboard" && <Leaderboard key={matchId} matchId={matchId} />}
          {tab === "Chat" && <LiveChat key={matchId} matchId={matchId} incomingChats={incomingChats} connectionStatus={connectionStatus} />}
          {tab === "Ask" && <AskKrikbuzz key={matchId} matchId={matchId} />}
        </div>
      </>}
    </main>
    <footer className="site-footer"><div className="page-width"><strong>Krikbuzz Live</strong><span>Cricket, ball by ball.</span></div></footer>
  </div>;
}

function MatchStats({ card }) {
  if (!card?.available) return <section className="section-panel"><h2>Match statistics</h2><p className="empty-state">Detailed statistics are not available yet.</p></section>;
  return <section className="section-panel"><div className="section-heading"><div><span className="eyebrow">Innings analysis</span><h2>Match statistics</h2></div></div>
    <div className="stats-grid"><div><span>Run rate</span><strong>{card.runRate}</strong></div>
      <div><span>Wickets</span><strong>{card.wickets}</strong></div><div><span>Extras</span><strong>{Object.values(card.extras || {}).reduce((a, b) => a + b, 0)}</strong></div>
      {card.target && <div><span>Target</span><strong>{card.target}</strong></div>}</div>
    <h3>Extras breakdown</h3><div className="stat-lines">{Object.entries(card.extras || {}).map(([name, value]) =>
      <div key={name}><span>{name.replaceAll("_", " ")}</span><b>{value}</b></div>)}</div>
    <h3>Partnerships</h3><div className="stat-lines">{(card.partnerships || []).map((p, i) =>
      <div key={i}><span>Stand {i + 1}</span><b>{p.runs} runs · {p.balls} balls</b></div>)}</div>
  </section>;
}
