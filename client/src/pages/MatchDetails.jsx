
import { useEffect, useState } from "react";
import { ArrowLeft, Wifi, WifiOff } from "lucide-react";
import { Link, useParams } from "react-router-dom";

import Navbar from "../components/layout/Navbar";
import Scoreboard from "../components/match/Scoreboard";
import BallTimeline from "../components/match/BallTimeline";

import Commentary from "../components/features/Commentary";
import AskKrikbuzz from "../components/features/AskKrikbuzz";
import LiveChat from "../components/features/LiveChat";
import Predictions from "../components/features/Predictions";
import Leaderboard from "../components/features/Leaderboard";
import AdminSimulation from "../components/features/AdminSimulation";

import useLiveMatch from "../hooks/useLiveMatch";
import { api } from "../services/api";

export default function MatchDetails() {
  const { matchId } = useParams();

  const [match, setMatch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const {
    balls,
    connectionStatus,
    loading: ballsLoading,
    lastSeq,
  } = useLiveMatch(matchId);

  useEffect(() => {
    const loadMatch = async () => {
      try {
        setLoading(true);
        setError("");

        const data = await api(`/matches/${matchId}`);
        setMatch(data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    loadMatch();
  }, [matchId]);

  const inningsNumber = match?.innings?.[0]?.number ?? 1;

  return (
    <div className="app-shell match-page-v2">
      <Navbar />

      <main className="match-container match-layout-v2">
        <Link to="/" className="back-link">
          <ArrowLeft size={16} />
          Back to matches
        </Link>

        {loading && (
          <p className="state-message">Loading match centre...</p>
        )}

        {error && (
          <p className="error-state">{error}</p>
        )}

        {!loading && match && (
          <>
            <section className="match-hero-v2">
              <div className="match-page-heading">
                <div>
                  <span className="section-kicker">
                    KRIKBUZZ MATCH CENTRE
                  </span>

                  <h1>
                    {match.teamA} <span>vs</span> {match.teamB}
                  </h1>
                </div>

                <div className={`connection-status ${connectionStatus}`}>
                  {connectionStatus === "connected" ? (
                    <Wifi size={16} />
                  ) : (
                    <WifiOff size={16} />
                  )}

                  {connectionStatus === "connected"
                    ? "Connected"
                    : "Reconnecting"}
                </div>
              </div>

              <Scoreboard match={match} />
            </section>

            <section className="match-timeline-section">
              <BallTimeline
                balls={balls}
                loading={ballsLoading}
                lastSeq={lastSeq}
              />
            </section>

            <section className="match-insights-section">
              <div className="match-section-heading">
                <div>
                  <span className="section-kicker">
                    FOLLOW THE ACTION
                  </span>
                  <h2>Follow the game</h2>
                </div>
              </div>

              <div className="match-insights-grid">
                <div className="match-commentary-area">
                  <Commentary matchId={matchId} />
                </div>

                <div className="match-ask-area">
                  <AskKrikbuzz matchId={matchId} />
                </div>
              </div>
            </section>

            <section className="match-community-section">
              <div className="match-section-heading">
                <div>
                  <span className="section-kicker">
                    THE FAN COMMUNITY
                  </span>
                  <h2>Community</h2>
                </div>

                <span>Chat with fellow cricket fans</span>
              </div>

              <LiveChat matchId={matchId} />
            </section>

            <section className="match-fanzone-section">
              <div className="match-section-heading">
                <div>
                  <span className="section-kicker">
                    TEST YOUR CRICKET INSTINCTS
                  </span>
                  <h2>Fan Zone</h2>
                </div>

                <span>Predict. Compete. Win points.</span>
              </div>

              <div className="fan-zone-grid">
                <Predictions
                  matchId={matchId}
                  inningsNumber={inningsNumber}
                  balls={balls}
                />

                <Leaderboard matchId={matchId} />
              </div>
            </section>

            <section className="match-admin-section">
              <AdminSimulation
                matchId={matchId}
                inningsId={match?.innings?.[0]?.id}
                balls={balls}
              />
            </section>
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
