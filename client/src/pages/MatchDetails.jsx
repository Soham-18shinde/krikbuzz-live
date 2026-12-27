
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
import {
  cachedMatch,
  cachedScorecard,
  savePublicMatch,
  savePublicScorecard,
} from "../services/offline-scorecard";

const tabs = ["Summary", "Scorecard", "Commentary", "Squads", "Fan zone"];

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

  return (
    <div className="app-shell match-page-v2">
      <Navbar />

      <main className="match-container match-layout-v2 match-editorial">
        <Link to="/" className="back-link">
          <ArrowLeft size={16} /> Back to matches
        </Link>

        {error && (
          <p role="alert" className="error-state">
            {error}
          </p>
        )}

        {!match && !error && <p>Loading match centre…</p>}

        {match && (
          <>
            {offline && (
              <p role="status" className="state-message">
                Offline · Showing a saved match snapshot. Scores may be stale.
              </p>
            )}

            <div className="match-editorial-heading">
              <div>
                <span className="section-kicker">
                  KRIKBUZZ MATCH CENTRE
                </span>
                <h1>
                  {match.teamA} <em>vs</em> {match.teamB}
                </h1>
              </div>

              <span className="connection-status">
                {connectionStatus === "connected" ? (
                  <Wifi size={16} />
                ) : (
                  <WifiOff size={16} />
                )}
                {connectionStatus === "connected"
                  ? "Connected"
                  : "Reconnecting"}
              </span>
            </div>

            <Scoreboard
              match={match}
              card={card?.available ? card : null}
            />

            <nav className="match-tabs" aria-label="Match sections">
              {tabs.map(t => (
                <button
                  key={t}
                  type="button"
                  aria-current={tab === t ? "page" : undefined}
                  onClick={() => setTab(t)}
                >
                  {t}
                </button>
              ))}
            </nav>

            {tab === "Summary" && (
              <div className="match-tab-content">
                <BallTimeline
                  balls={currentBalls}
                  loading={ballsLoading}
                />

                <div className="match-insights-grid">
                  <Commentary
                    key={`commentary-${matchId}`}
                    matchId={matchId}
                  />

                  <AskKrikbuzz
                    key={`ask-${matchId}`}
                    matchId={matchId}
                  />
                </div>
              </div>
            )}

            {tab === "Scorecard" && (
              <MatchScorecard
                key={`scorecard-${matchId}`}
                match={match}
                lastSeq={lastSeq}
                connectionEpoch={connectionEpoch}
              />
            )}

            {tab === "Commentary" && (
              <Commentary
                key={`commentary-${matchId}`}
                matchId={matchId}
              />
            )}

            {tab === "Squads" && <Squads squad={match.squad} />}

            {tab === "Fan zone" && (
              <div className="match-tab-content">
                <div className="fan-zone-grid">
                  <Predictions
                    key={`predictions-${matchId}`}
                    matchId={matchId}
                    inningsNumber={current?.number ?? 1}
                    inningsId={current?.id}
                    balls={currentBalls}
                  />

                  <Leaderboard
                    key={`leaderboard-${matchId}`}
                    matchId={matchId}
                  />
                </div>

                <LiveChat
                  key={`chat-${matchId}`}
                  matchId={matchId}
                  incomingChats={incomingChats}
                  connectionStatus={connectionStatus}
                />

                <AskKrikbuzz
                  key={`ask-${matchId}`}
                  matchId={matchId}
                />

                <AdminSimulation
                  matchId={matchId}
                  inningsId={current?.id}
                />
              </div>
            )}
          </>
        )}
      </main>

      <footer className="footer">
        <strong>KRIKBUZZ LIVE</strong>
        <span>Built for cricket fans, one ball at a time.</span>
      </footer>
    </div>
  );
}
