
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, RefreshCw } from "lucide-react";
import Navbar from "../components/layout/Navbar";
import LoadingPanel from "../components/layout/LoadingPanel";
import MatchCard from "../components/match/MatchCard";
import { getTeamFlag } from "../utils/teamFlag";
import { api } from "../services/api";

export default function Home() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadMatches = async () => {
    try {
      setMatches(await api("/matches"));
      setError("");
    } catch (err) {
      setError(err.message || "Unable to load matches.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;

    api("/matches")
      .then(data => {
        if (active) {
          setMatches(data);
          setError("");
        }
      })
      .catch(err => {
        if (active) setError(err.message || "Unable to load matches.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const refresh = () => {
    setLoading(true);
    setError("");
    void loadMatches();
  };

  const featured = matches.find(m => m.status === "LIVE");
  const innings = featured?.innings?.at(-1);

  // Hide duplicate LIVE fixtures involving the same two teams.
  // Keep the first match returned by the API.
  const seenLiveFixtures = new Set();

  const uniqueLiveMatches = matches.filter(match => {
    if (match.status !== "LIVE") return false;

    const teams = [match.teamA, match.teamB]
      .map(team => String(team || "").trim().toLowerCase())
      .sort();

    const fixtureKey = teams.join("::");

    if (seenLiveFixtures.has(fixtureKey)) return false;

    seenLiveFixtures.add(fixtureKey);
    return true;
  });

  const groups = [
    ["Live now", uniqueLiveMatches],
    ["Upcoming", matches.filter(m => m.status === "UPCOMING")],
    ["Completed", matches.filter(m => m.status === "COMPLETED")],
  ];

  return (
    <div className="app-shell home-page">
      <Navbar />

      <main className="page-width home-content">
        <header className="home-heading">
          <div>
            <span className="eyebrow">Krikbuzz cricket desk</span>
            <h1>Cricket centre</h1>
            <p>Live scores, match stories and your cricket community.</p>
          </div>

          <button
            className="outline-button refresh-button"
            onClick={refresh}
            disabled={loading}
          >
            <RefreshCw size={16} /> Refresh
          </button>
        </header>

        {featured && (
          <Link to={`/match/${featured.id}`} className="featured-match">
            <div className="featured-label">
              <span className="status-pill">
                <i />Live match
              </span>
              <span>{featured.venue || "International cricket"}</span>
            </div>

            <div className="featured-body">
              <div className="featured-teams">
                <div>
                  {getTeamFlag(featured.teamA)}
                  <strong>{featured.teamA}</strong>
                </div>
                <span className="versus">vs</span>
                <div>
                  {getTeamFlag(featured.teamB)}
                  <strong>{featured.teamB}</strong>
                </div>
              </div>

              <div className="featured-score">
                {innings ? (
                  <>
                    <span>{innings.battingTeam} batting</span>
                    <strong>{innings.runs}/{innings.wickets}</strong>
                    <small>
                      {Math.floor(innings.legalBalls / 6)}.
                      {innings.legalBalls % 6} overs
                    </small>
                  </>
                ) : (
                  <span>Score unavailable</span>
                )}
              </div>
            </div>

            <div className="featured-footer">
              Open live match centre <ArrowRight size={17} />
            </div>
          </Link>
        )}

        <section id="features" className="fixture-section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Match schedule</span>
              <h2>Fixtures & results</h2>
            </div>
          </div>

          {loading && <LoadingPanel label="Loading matches…" />}

          {error && (
            <div className="error-state" role="alert">
              {error}
              <button onClick={refresh}>Try again</button>
            </div>
          )}

          {!loading && !error && !matches.length && (
            <p className="empty-state">
              No matches available right now.
            </p>
          )}

          {!loading &&
            !error &&
            groups.map(([label, list]) =>
              list.length > 0 && (
                <section className="fixture-group" key={label}>
                  <div className="fixture-group-heading">
                    <h3>{label}</h3>
                    <span>
                      {list.length} {list.length === 1 ? "match" : "matches"}
                    </span>
                  </div>

                  <div className="fixture-list">
                    {list.map(match => (
                      <MatchCard key={match.id} match={match} />
                    ))}
                  </div>
                </section>
              )
            )}
        </section>
      </main>

      <footer className="site-footer">
        <div className="page-width">
          <strong>Krikbuzz Live</strong>
          <span>Cricket, ball by ball.</span>
        </div>
      </footer>
    </div>
  );
}
