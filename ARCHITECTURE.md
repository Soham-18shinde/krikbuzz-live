# Krikbuzz Live architecture

```mermaid
flowchart LR
  UI[React match centre] -->|HTTP| API[Express API]
  API --> DB[(PostgreSQL / Prisma)]
  API <-->|WebSocket| UI
  SIM[Demo simulator] -->|locked delivery transaction| DB
  SIM --> WS[WebSocket fanout]
  API --> WS
  DB -->|reconciliation and replay| WS
  WS -->|ball and chat events| UI
  WS <-->|optional pub/sub| R[(Redis)]
  API -->|optional chat window| R
  API -->|Ask snapshot| LLM[Configured LLM]
  API -->|chat moderation| LLM
  WORK[Commentary worker] -->|claim and persist| DB
  WORK -->|batched commentary| LLM
```

## Data and request flow

The browser loads public match data over HTTP and subscribes to `/ws?matchId=<id>&since=<seq>`.
The server sends recorded balls in ascending order, buffers concurrent live balls during replay,
then flushes consecutive events. The client tracks its last contiguous sequence, fetches gaps
through the ball-history endpoint and reconnects with backoff. Ball events are flat objects
with `type: "ball"` and the stored ball fields. Chat events retain their `data` envelope.

Express handles authentication, match queries, predictions, chat and questions. Signup and login
return a token and user; authenticated requests carry the token to the server. Matches own innings,
balls, squad entries, predictions and chat messages. Squad entries and ball player references
link to players. A ball has one commentary job.

Delivery transactions serialize per match, allocate the next sequence, update innings totals,
create the commentary job and settle completed-over predictions. The simulator runs independently
of the commentary worker. A prediction takes the same match lock, checks that the over has not
started and inserts under a unique user/match/cycle/innings/over constraint. Six legal balls
settle the over; extras contribute to its runs.

## Realtime and recovery

Local publishers broadcast after commit. Optional Redis pub/sub forwards balls and chat to other
instances and suppresses the publisher's own echo. Redis also provides a shared rolling chat
window. Without Redis, chat fanout and rate limits are process-local. With Redis configured but
unavailable, chat submission returns 503. PostgreSQL remains authoritative for balls, with
500 ms reconciliation for missed publications. Chat missed during a Redis interruption is
available through chat history after reload.

Slow sockets are disconnected when buffered output exceeds 1 MiB or pending events exceed
their bounds. Clients can reconnect and replay. Replay currently reads the full requested
history into memory, so long histories need pagination before large-scale use.

## AI and failure handling

The commentary worker claims up to ten jobs under a database lock, reserves provider quota,
and writes results after validation. Leases recover interrupted work. Transient errors back off,
429 respects Retry-After, and malformed batches become failed after three attempts.
It validates echoed delivery facts and some contradictory event wording. Free-form commentary
can still contain unsupported language; this is not a complete semantic verifier.

An innings completion creates a unique summary job in the delivery transaction.
The same worker leases it and shares its provider budget with commentary. The model
selects and orders verified scorecard statements, which the server renders and stores.
No historical jobs are created automatically. Summary generation never runs on the
delivery broadcast path.

Ask builds a fresh scorecard and recent-ball snapshot for each request. The model selects a
supported intent and, where needed, a recorded player ID. The server renders the answer from
the snapshot, ignoring model-written claims. Unsupported selections return a capability
message. Provider failure or the per-process request limit falls back to the existing
deterministic question matcher. Chat moderation calls Gemini and fails closed when unavailable.

## Scale and trade-offs

The local 50-client test measures loopback publish-to-receive latency, including reconnects.
It does not establish deployed capacity. At 100,000 fans, socket memory, outbound bandwidth,
replay query volume, per-match fanout and database connection limits need measurement.
Use multiple persistent WebSocket instances behind a load balancer, shared pub/sub,
bounded queues, connection and bandwidth limits, and a dedicated simulator/worker deployment.
Batch and paginate replay, reduce per-client database polling, monitor lag and apply
backpressure. Redis is not durable history. Size PostgreSQL pools across all replicas.

The production build generates a service worker for the static shell. Public match and
scorecard snapshots are stored locally and marked stale when the network is unavailable.
Authentication and private API responses are not cached by the worker.
