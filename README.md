# Krikbuzz Live

Live cricket match centre built with React, Express, PostgreSQL, Prisma and WebSockets.

## Local setup

Use Node.js 24 and a local PostgreSQL database. Configure server environment variables in your own environment or an untracked `server/.env`.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Server token signing secret |
| `PORT` | Optional HTTP and WebSocket port, defaults to 5000 |
| `GEMINI_KEY` | Optional Gemini provider key for commentary and chat moderation |
| `GEMINI_MODEL` | Optional Gemini model identifier |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | Optional additional commentary provider and model |
| `COMMENTARY_RPM` | Commentary requests per minute, default 2 |
| `COMMENTARY_DAILY_LIMIT` | Daily requests per provider, default 1000 |
| `COMMENTARY_INTERVAL_MS` | Minimum interval between commentary requests, default 30000 |
| `COMMENTARY_WORKER_ENABLED` | Set to `false` to disable external commentary calls |
| `VITE_API_URL` | Client API base URL, defaults to `/api` in production |
| `VITE_WS_URL` | Client WebSocket origin, defaults to the page origin in production |

Client variables belong in the client build environment. Keep provider keys and database credentials on the server.

From the repository root, run the following in separate terminals.

```powershell
Set-Location server
npm ci
npx prisma generate
npx prisma migrate deploy
npm run dev
```

```powershell
Set-Location client
npm ci
npm run dev
```

Open the Vite URL and select the demo match. The backend creates `demo` on startup if absent. An existing demo without a complete squad is left untouched and simulation waits for an explicit reset.

## Demo cycles and records

Each cycle is a T20 match with innings 1 and 2. A chase ends at the target, ten wickets or the legal ball limit. The next cycle starts with India batting. Match-wide ball sequence numbers continue increasing across cycles. The simulator uses persisted illustrative team selections, which are not official current squads. Scorecards are calculated from recorded delivery events. Legacy matches without player events show a message that detailed figures are unavailable.

## Reset a local demo

Stop the backend first. Confirm that the configured database is a disposable local development database and take a backup if needed. Apply migrations before resetting.

```powershell
Set-Location server
$env:NODE_ENV = "development"
npm run reset:demo
```

The command requires a loopback database host and development or test mode. It archives the existing `demo` match under a new ID, preserving its related deliveries, predictions and chat, then creates a clean `demo` with squads and its first innings in one transaction. It does not delete user accounts or other matches. Restart the backend after a successful reset. Do not run the reset against production.

For a new local database, `npm run seed:demo` creates the demo without archiving anything. It refuses an incompatible existing demo.

## Repair the described Neon demo

Stop the simulator processes and take a database backup first. Run the read-only inspection from a trusted environment with the intended Neon connection configured.

```powershell
Set-Location server
npm run inspect:neon-demo
```

After reviewing the counts, invoke the repair explicitly.

```powershell
npm run repair:neon-demo
```

The command requires a Neon hostname and checks that the live India versus Australia demo has eight innings, no squad records and at least one delivery. It verifies the database foreign keys use cascading ID updates, archives the old match, checks related record counts and creates the clean demo in one transaction. Unexpected records or foreign keys cause the transaction to abort. The local reset command remains separate.

## Commentary capacity

Each delivery creates a pending job in the same transaction. The worker batches up to ten jobs, validates the returned match and ball identifiers, and records generated or failed results. Quota and provider errors preserve pending work. A provider that returns 429 is paused using Retry-After when supplied, with exponential backoff capped at one hour otherwise. Permanent request errors pause that provider for at least one hour. Invalid batches become FAILED after three attempts with an error code. Expired processing leases are recovered automatically. An additional configured provider can handle subsequent batches.

The worker starts with the backend unless `COMMENTARY_WORKER_ENABLED=false`. Startup warns if no provider is configured. Run a persistent backend process and ensure at least one instance has the worker enabled. Restart it after changing provider configuration. The shared database enforces the request interval and daily budget across instances.

At one ball every three seconds, a full day produces about 28,800 balls. Ten balls per request require about 2,880 requests per day and two requests per minute. The default daily limit deliberately permits a backlog. Configure limits to match the actual provider allowance. Chat moderation makes separate provider requests and consumes additional quota. If moderation is unavailable, chat submission returns 503.

## Checks

```powershell
Set-Location server
npm test
npx prisma validate
npx prisma generate
```

```powershell
Set-Location client
npm run build
```

The tests use local fixtures and a loopback WebSocket server. They do not call external AI providers or verify PostgreSQL persistence. For a database-backed check, disable the commentary worker before starting the backend, then inspect `/api/health`, `/api/matches/demo` and `/api/matches/demo/balls?since=0`. Reconnect to `/ws?matchId=demo&since=<last-sequence>` to verify replay.

## Hosting

Run the backend on a persistent Node process that supports WebSocket upgrades. Delivery reconciliation checks the database every 500 ms for active matches across replicas. Chat broadcasts remain local to the receiving process, so use one backend replica for the full chat experience. Configure HTTPS and a matching `wss` origin in production. Serve the client build with SPA route fallback.

For a Node hosting service, use `server` as the working directory, `npm ci` and `npx prisma generate` as build steps, `npx prisma migrate deploy` as the release step, and `npm start` as the start command. Configure the Neon connection and other server variables in the host's environment settings.

For static hosting, use `client` as the working directory, `npm ci` and `npm run build` as build steps, and `dist` as the publish directory. Configure the host to serve `index.html` for application routes. For separate hosts, set `VITE_API_URL` to the backend HTTPS origin plus `/api` and `VITE_WS_URL` to its `wss` origin before building.

Review changes before pushing the current branch.

```powershell
git status
git diff
git add -p
git add README.md client/src/MatchEditorial.css client/src/assets/india.svg client/src/assets/australia.svg client/src/assets/sri-lanka.svg client/src/components/match/MatchScorecard.jsx server/prisma/migrations/20261226000000_cricket_scorecards server/reset-demo.js server/repair-neon-demo.js server/services server/test
git diff --cached
git commit -m "Complete live cricket scoring and match centre"
git push -u origin HEAD
```

Check the staged diff for unrelated changes before committing. Do not stage environment files.
