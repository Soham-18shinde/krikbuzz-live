import { Link } from "react-router-dom";
import { getTeamFlag } from "../utils/teamFlag";
import { useEffect, useState } from "react";
import Navbar from "../components/layout/Navbar";
import MatchCard from "../components/match/MatchCard";
import { api } from "../services/api";
import { ArrowUpRight, RefreshCw } from "lucide-react";

export default function Home() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadMatches = async () => {
    try {
      const data = await api("/matches");
      setMatches(data);
      setError("");
    } catch (err) {
      setError(err.message || "Unable to load matches.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    api("/matches").then(data => {
      if (active) { setMatches(data); setError(""); }
    }).catch(err => {
      if (active) setError(err.message || "Unable to load matches.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const refresh = () => {
    setLoading(true);
    setError("");
    void loadMatches();
  };

  const liveMatches = matches.filter((match) => match.status === "LIVE");
  const otherMatches = matches.filter((match) => match.status !== "LIVE");
  const featuredMatch = liveMatches[0];

  const featuredInnings = featuredMatch?.innings?.at(-1);

  return (
    <div className="app-shell home-v2">
      <Navbar />

      <main className="home-v2-container">
        <section className="home-v2-intro">
          <div>
            <span className="home-v2-kicker">
              <span className="home-v2-kicker-line" />
              THE GAME, AS IT HAPPENS
            </span>

            <h1>
              Every ball
              <br />
              <span>has a story.</span>
            </h1>

            <p>
              Follow the score. Read the game. Be part of every moment.
            </p>
          </div>

          <div className="home-v2-edition">
            <span>YOUR HOME FOR</span>
            <strong>LIVE CRICKET</strong>
            <span className="home-v2-edition-mark">EST. FOR THE FANS</span>
          </div>
        </section>

        {featuredMatch && (
          <Link
            to={`/match/${featuredMatch.id}`}
            className="home-v2-featured"
          >
            <div className="home-v2-featured-top">
              <span className="home-v2-live-label">
                <span className="live-dot" />
                LIVE MATCH
              </span>
              <span className="home-v2-featured-venue">
                {featuredMatch.venue || "International Cricket"}
              </span>
              <ArrowUpRight size={18} />
            </div>

            <div className="home-v2-featured-main">
              <div className="home-v2-featured-teams">
                <div className="home-v2-featured-team">
                  <span>{getTeamFlag(featuredMatch.teamA)}</span>
                  <strong>{featuredMatch.teamA}</strong>
                </div>
                <span className="home-v2-featured-vs">VS</span>
                <div className="home-v2-featured-team">
                  <span>{getTeamFlag(featuredMatch.teamB)}</span>
                  <strong>{featuredMatch.teamB}</strong>
                </div>
              </div>

              <div className="home-v2-featured-score">
                {featuredInnings ? (
                  <>
                    <span>{featuredInnings.battingTeam} batting</span>
                    <strong>
                      {featuredInnings.runs}
                      <i>/</i>
                      {featuredInnings.wickets}
                    </strong>
                    <small>
                      {Math.floor(featuredInnings.legalBalls / 6)}.
                      {featuredInnings.legalBalls % 6} overs
                    </small>
                  </>
                ) : (
                  <span>Scorecard updating</span>
                )}
              </div>
            </div>

            <div className="home-v2-featured-bottom">
              <span>FOLLOW THE MATCH</span>
              <span>OPEN LIVE CENTRE <ArrowUpRight size={14} /></span>
            </div>
          </Link>
        )}

        <section className="home-v2-matches">
          <div className="home-v2-section-heading">
            <div>
              <span className="home-v2-kicker">
                THE FIXTURES
              </span>
              <h2>On the field<span>.</span></h2>
            </div>

            <button
              className="home-v2-refresh"
              onClick={refresh}
              disabled={loading}
              aria-label="Refresh matches"
            >
              <RefreshCw size={15} className={loading ? "is-spinning" : ""} />
              <span>Refresh</span>
            </button>
          </div>

          {loading && (
            <p className="home-v2-state">Checking the latest scores...</p>
          )}

          {error && (
            <div className="home-v2-error">
              <p>{error}</p>
              <button onClick={refresh}>Try again</button>
            </div>
          )}

          {!loading && !error && matches.length === 0 && (
            <div className="home-v2-empty">
              <span>NO FIXTURES RIGHT NOW</span>
              <h3>The pitch is quiet.</h3>
              <p>New matches will appear here when they are added.</p>
            </div>
          )}

          {!loading && !error && (
            <>
              {liveMatches.length > 0 && (
                <div className="home-v2-group">
                  <div className="home-v2-group-heading">
                    <h3><span className="live-dot" /> Live now</h3>
                    <span>{String(liveMatches.length).padStart(2, "0")} MATCHES</span>
                  </div>

                  <div className="home-v2-match-list">
                    {liveMatches.map((match) => (
                      <MatchCard key={match.id} match={match} />
                    ))}
                  </div>
                </div>
              )}

              {otherMatches.length > 0 && (
                <div className="home-v2-group">
                  <div className="home-v2-group-heading">
                    <h3>More cricket</h3>
                    <span>{String(otherMatches.length).padStart(2, "0")} MATCHES</span>
                  </div>

                  <div className="home-v2-match-list">
                    {otherMatches.map((match) => (
                      <MatchCard key={match.id} match={match} />
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </main>

      <footer className="home-v2-footer">
        <strong>KRIKBUZZ<span> LIVE</span></strong>
        <span>Made for the love of the game.</span>
      </footer>
    </div>
  );
}
