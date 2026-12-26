# Krikbuzz Live

A real-time cricket match centre. A ball simulator drives an always-live demo match (`demo`); fans watch the
scoreboard and ball-by-ball feed update live, predict each over, chat, and ask questions about the match.

```
 browser (React, mobile-first) ──HTTP──▶ Express API ──▶ PostgreSQL (users, balls, predictions, chat, commentary)
        ▲                                     │
        └────────WebSocket /ws◀── hub ◀── ball simulator (1 ball / BALL_MS) ──▶ Groq LLM (commentary, Q&A, moderation)
```

One Node process serves the API, the WebSocket hub and the built web app (`server/public`).

## Run it

Needs Node 20+ and PostgreSQL. Create an empty database called `krikbuzz`.

```
cd server
copy .env.example .env      (Mac/Linux: cp .env.example .env)   then edit DATABASE_URL, JWT_SECRET, admin login
npm install
npm start                   → http://localhost:3000
```

The web app is already built into `server/public`. To change the UI: `cd client && npm install && npm run build`
(`npm run dev` gives hot reload on :5173 and proxies to the server).

| Variable | Meaning |
|---|---|
| `DATABASE_URL` | Postgres connection string. Special characters in the password must be URL-encoded. |
| `JWT_SECRET` | Required. Long random text. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Admin account created at start. Sign-up can never create an admin. |
| `BALL_MS` | Milliseconds between simulated balls (default 2500; the brief asks for at most 3000). |
| `GROQ_API_KEY` | Optional. Without it, commentary uses templates and chat uses a word list. |
| `GROQ_MODEL` | One model or a comma-separated list. When one hits its free quota (429) or is missing (404) the next is tried. |
| `AI_RPM` | Max AI commentary calls per minute; the rest use template lines. |

## API

All JSON. Bearer token: `Authorization: Bearer <token>`.

| Endpoint | Notes |
|---|---|
| `GET /api/health` | `{status:"ok"}` |
| `POST /api/auth/signup`, `/login` | `{token, user}`. Roles `fan` / `admin`, enforced on the server. |
| `GET /api/matches` | Matches with the live score. |
| `GET /api/matches/:id/summary` | Score, last 36 balls, commentary and `lastSeq`, read at one consistent point. |
| `GET /api/matches/:id/balls?since=<seq>` | Every ball after `seq`. |
| `GET /api/matches/:id/predictions/next` | The open over, and the fan's pick for it. |
| `POST /api/matches/:id/predictions` | `{innings, over, bucket}`; bucket `0-5`, `6-10`, `11+`. 409 if locked or already predicted. |
| `GET /api/matches/:id/leaderboard` | Ranked by points. |
| `GET/POST /api/matches/:id/chat` | Post `{text}`. 429 above 5 messages / 10 s, 422 if moderation blocks it. |
| `GET /api/matches/:id/commentary` | One line per ball. |
| `POST /api/matches/:id/ask` | `{question}` → `{answer, answerable, source}`. |
| `POST /api/matches/:id/simulate` | Admin only. Bowls one extra ball. |

**WebSocket** `/ws?matchId=demo&since=<seq>`. Messages are JSON with a `type`:
`ball` (has the increasing integer `seq`), `commentary` (`ballSeq`), `chat`, `leaderboard`.

## How the key requirements work

**Reconnect without missing a ball.** Every ball is stored with a `seq`. A client connects with the last `seq` it saw.
The server registers the socket first and buffers any live balls, then sends everything after `since` from the
database, then flushes the buffer, skipping anything already sent. So replay comes first, in order, with no gap and no duplicate.
The browser reconnects with back-off and also when the phone wakes up or comes back online.

**Scoreboard correct to the ball.** The score is derived from the stored balls with one pure function (`cricket.js`),
also used to rebuild state after a restart. Wides and no-balls add runs but are not legal balls, so overs are right.
The client applies the same rule to each incoming ball, and starts from `/summary`, which is read together with `lastSeq`.

**Predictions.** The open over is the next over that has not started. The lock check and the insert run inside the
same queue that bowls balls, so a ball cannot arrive between them. One prediction per fan per over (database unique key).
Scoring happens when the over's sixth legal ball (or the innings end) is stored: 10 for the right bucket, 3 for the
neighbouring one. If an innings ends early, predictions for overs that never happen are cancelled.

**Keeping the AI honest.**
- *Commentary* sees one ball's data only, so there are no stats to invent. The line is then checked: any number not in
  the ball, "four" or "six" that does not match the runs, or a wicket that did not happen, is rejected and replaced by a
  template line. It runs after the ball is broadcast, so a slow or dead AI never delays the feed.
- *Ask the match* computes every fact (scores, top scorer, wickets, over runs) in code from stored balls. The model
  may only rephrase those facts. If its answer contains a number that is not in the facts, it is discarded and a
  rule-based answer is used. If the question cannot be answered from the data, the reply is a refusal.
- *Moderation* runs a fast word list first, then the model. If the model is down, the word list still applies.

## What breaks first at 100,000 fans (reasoned, not load-tested)

1. **`GET /predictions/next` after every ball.** The Predict tab asks once per ball per fan: 100k fans at one ball every 3 s is
   about 33,000 requests per second, each hitting Postgres. Fix: push the open over over the WebSocket and read picks from cache.
2. **Reconnect storms.** After a network blip, every client asks the database for missed balls at once. Fix: keep the last few
   hundred balls in memory (they are immutable) and cache `/summary` for a second.
3. **One Node process holds every socket.** Memory and the event loop run out well before 100k. Fix: several instances behind a
   load balancer with Redis pub/sub so each instance fans out to its own sockets. **Not built here** (the G1 item).
4. **Groq free quota.** Already tight: commentary degrades to templates, which is why the fallback exists.

## Tests

```
cd server && npm test              unit tests: scoring, openOver, rate limit, moderation, commentary/ask guardrails, model fallback
cd server && node test/contract.mjs   API + WebSocket checks against a running server (use BALL_MS=300)
cd server && node test/live.mjs       50 clients receive every ball in order; reconnect replay
cd client && npm test              scoreboard logic used by the browser
```

## Not done

Redis scale-out (G1), AI innings summary (G2), push notifications, offline PWA, voice. The AI features were
exercised with fake models in tests; the real Groq path depends on your key and its free quota.
