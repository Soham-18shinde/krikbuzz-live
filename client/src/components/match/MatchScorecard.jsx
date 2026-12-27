
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import {
  cachedScorecard,
  savePublicScorecard,
} from "../../services/offline-scorecard";

const extraNames = {
  WIDE: "Wides",
  NO_BALL: "No-balls",
  BYE: "Byes",
  LEG_BYE: "Leg-byes",
};

const dismissal = (value) => {
  if (!value) return "Not out";

  const labels = {
    CAUGHT: "Caught",
    BOWLED: "Bowled",
    LBW: "LBW",
    STUMPED: "Stumped",
    RUN_OUT: "Run out",
    HIT_WICKET: "Hit wicket",
    RETIRED_HURT: "Retired hurt",
    RETIRED_OUT: "Retired out",
    HIT_TWICE: "Hit the ball twice",
    OBSTRUCTING_THE_FIELD: "Obstructing the field",
    TIMED_OUT: "Timed out",
    HANDLED_THE_BALL: "Handled the ball",
  };

  if (typeof value === "object") {
    return (
      value.description ||
      value.text ||
      value.type ||
      "Dismissed"
    );
  }

  const normalized = String(value).toUpperCase().replaceAll(" ", "_");

  return labels[normalized] ||
    String(value)
      .toLowerCase()
      .replaceAll("_", " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());
};

const tableStyle = {
  width: "100%",
  tableLayout: "fixed",
  borderCollapse: "collapse",
};

const leftCell = {
  textAlign: "left",
  verticalAlign: "middle",
};

const rightCell = {
  textAlign: "right",
  verticalAlign: "middle",
  fontVariantNumeric: "tabular-nums",
};

export default function MatchScorecard({
  match,
  lastSeq,
  connectionEpoch,
}) {
  const latest = match.innings.at(-1);

  const [selection, setSelection] = useState(null);
  const [loadedCard, setCard] = useState(null);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);

  const cycle = selection?.cycle ?? latest?.cycle ?? 1;
  const number = selection?.number ?? latest?.number ?? 1;

  const card =
    loadedCard?.innings?.cycle === cycle &&
    loadedCard?.innings?.number === number
      ? loadedCard
      : null;

  const summaryStatus = card?.summary?.status;
  const recordedInnings = match.scorecardInnings ?? match.innings;

  const cycles = [
    ...new Set(recordedInnings.map((i) => i.cycle)),
  ].sort((a, b) => b - a);

  const innings = recordedInnings
    .filter((i) => i.cycle === cycle)
    .sort((a, b) => a.number - b.number);

  useEffect(() => {
    let active = true;

    api(`/matches/${match.id}/scorecard?cycle=${cycle}&innings=${number}`)
      .then((data) => {
        if (!active) return;

        savePublicScorecard(match.id, cycle, number, data);
        setCard(data);
        setError("");
        setStale(false);
      })
      .catch((err) => {
        if (!active) return;

        const cached = cachedScorecard(match.id, cycle, number);

        if (cached && (err instanceof TypeError || !navigator.onLine)) {
          setCard(cached.data);
          setStale(true);
          setError("");
        } else {
          setCard(null);
          setError(err.message);
        }
      });

    return () => {
      active = false;
    };
  }, [match.id, cycle, number, lastSeq, connectionEpoch]);

  useEffect(() => {
    if (!["PENDING", "PROCESSING"].includes(summaryStatus)) return;

    let active = true;
    let busy = false;

    const timer = setInterval(async () => {
      if (busy || !navigator.onLine) return;

      busy = true;

      try {
        const data = await api(
          `/matches/${match.id}/scorecard?cycle=${cycle}&innings=${number}`
        );

        if (active) {
          setCard(data);
          savePublicScorecard(match.id, cycle, number, data);
        }
      } catch {
        // Keep the last snapshot and retry.
      } finally {
        busy = false;
      }
    }, 15000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [match.id, cycle, number, summaryStatus]);

  return (
    <section className="scorecard-sheet">
      {stale && (
        <p role="status">Saved scorecard · May be stale</p>
      )}

      <div className="sheet-heading">
        <div>
          <span className="section-kicker">MATCH RECORD</span>
          <h2>Scorecard</h2>
        </div>

        <label>
          Match cycle
          <select
            value={cycle}
            onChange={(e) =>
              setSelection({
                cycle: +e.target.value,
                number: 1,
              })
            }
          >
            {cycles.map((c) => (
              <option key={c} value={c}>
                Cycle {c}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="innings-tabs" aria-label="Select innings">
        {innings.map((i) => (
          <button
            key={i.id}
            type="button"
            aria-pressed={number === i.number}
            onClick={() => setSelection({ cycle, number: i.number })}
          >
            {i.battingTeam} · Innings {i.number}
          </button>
        ))}

        {selection && (
          <button type="button" onClick={() => setSelection(null)}>
            Follow live
          </button>
        )}
      </div>

      {error ? (
        <p role="alert">{error}</p>
      ) : !card ? (
        <p>Loading scorecard…</p>
      ) : !card.available ? (
        <p>{card.reason}</p>
      ) : (
        <>
          <div className="sheet-total">
            <strong>
              {card.innings.battingTeam} {card.total}/{card.wickets}
            </strong>
            <span>
              {card.overs} overs · RR {card.runRate}
            </span>
            {card.target && <span>Target {card.target}</span>}
          </div>

          {card.result && (
            <p className="sheet-result">{card.result}</p>
          )}

          {card.innings.completed && (
            <section aria-label="Innings summary">
              <h3>Innings summary</h3>
              {summaryStatus === "GENERATED" ? (
                <p>{card.summary.text}</p>
              ) : ["PENDING", "PROCESSING"].includes(summaryStatus) ? (
                <p role="status">
                  Summary is awaiting AI processing.
                </p>
              ) : (
                <p>Summary unavailable for this innings.</p>
              )}
            </section>
          )}

          <h3>Batting</h3>

          <div className="table-scroll">
            <table className="scorecard-batting-table" style={tableStyle}>
              <colgroup>
                <col style={{ width: "24%" }} />
                <col style={{ width: "38%" }} />
                <col style={{ width: "7%" }} />
                <col style={{ width: "7%" }} />
                <col style={{ width: "7%" }} />
                <col style={{ width: "7%" }} />
                <col style={{ width: "10%" }} />
              </colgroup>

              <thead>
                <tr>
                  <th style={leftCell}>Batter</th>
                  <th style={leftCell}>Dismissal</th>
                  {["R", "B", "4s", "6s", "SR"].map((heading) => (
                    <th key={heading} style={rightCell}>
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {card.batting
                  .filter((b) => b.participated)
                  .map((b) => (
                    <tr key={b.id}>
                      <th scope="row" style={leftCell}>
                        {b.name}
                      </th>
                      <td
                        className="dismissal-cell"
                        style={leftCell}
                      >
                        {dismissal(b.dismissal)}
                      </td>
                      <td style={rightCell}>{b.runs}</td>
                      <td style={rightCell}>{b.balls}</td>
                      <td style={rightCell}>{b.fours}</td>
                      <td style={rightCell}>{b.sixes}</td>
                      <td style={rightCell}>{b.strikeRate}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          <p>
            <b>Yet to bat</b> ·{" "}
            {card.batting
              .filter((b) => !b.participated)
              .map((b) => b.name)
              .join(", ") || "None"}
          </p>

          <p>
            <b>Extras</b> ·{" "}
            {Object.entries(card.extras)
              .map(([key, value]) => `${extraNames[key]} ${value}`)
              .join(" · ")}
          </p>

          <h3>Bowling</h3>

          <div className="table-scroll">
            <table style={tableStyle}>
              <thead>
                <tr>
                  {["Bowler", "O", "M", "R", "W", "Econ", "Wd", "NB"].map(
                    (heading, index) => (
                      <th
                        key={heading}
                        style={index === 0 ? leftCell : rightCell}
                      >
                        {heading}
                      </th>
                    )
                  )}
                </tr>
              </thead>

              <tbody>
                {card.bowling.map((b) => (
                  <tr key={b.id}>
                    <th scope="row" style={leftCell}>{b.name}</th>
                    <td style={rightCell}>{b.overs}</td>
                    <td style={rightCell}>{b.maidens}</td>
                    <td style={rightCell}>{b.runs}</td>
                    <td style={rightCell}>{b.wickets}</td>
                    <td style={rightCell}>{b.economy}</td>
                    <td style={rightCell}>{b.wides}</td>
                    <td style={rightCell}>{b.noBalls}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3>Fall of wickets</h3>
          <p>
            {card.fall
              .map(
                (f) =>
                  `${f.score}/${f.wicket} (${f.name}, ${f.overs})`
              )
              .join(" · ") || "No wickets yet"}
          </p>

          <h3>Partnerships</h3>
          <p>
            {card.partnerships
              .map((p) => `${p.runs} runs from ${p.balls} balls`)
              .join(" · ") || "No partnerships recorded"}
          </p>
        </>
      )}
    </section>
  );
}

export function Squads({ squad = [] }) {
  const teams = [...new Set(squad.map((p) => p.team))];

  return (
    <section className="scorecard-sheet">
      <span className="section-kicker">TEAM SHEETS</span>
      <h2>Squads</h2>

      {!teams.length && (
        <p>Squads have not been recorded for this match.</p>
      )}

      <div className="squad-grid">
        {teams.map((team) => (
          <div key={team}>
            <h3>{team}</h3>

            <h4>Playing XI</h4>
            <ol>
              {squad
                .filter((p) => p.team === team && p.playingXI)
                .sort((a, b) => a.battingOrder - b.battingOrder)
                .map((p) => (
                  <li key={p.playerId}>
                    {p.player.name}
                    {p.captain ? " · Captain" : ""}
                    {p.keeper ? " · Wicketkeeper" : ""}
                  </li>
                ))}
            </ol>

            <h4>Substitutes</h4>
            <ul>
              {squad
                .filter((p) => p.team === team && !p.playingXI)
                .map((p) => (
                  <li key={p.playerId}>{p.player.name}</li>
                ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
