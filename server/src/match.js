import { q } from './db.js';
import { apply, makeBall, nextState, newInnings } from './cricket.js';

export const MATCH_ID = 'demo';
let state = null, seq = 0, queue = Promise.resolve();
const listeners = new Set();
export const onBall = (fn) => listeners.add(fn);
// state and last seq read together, so a client can start its live stream exactly after it
export const snapshot = () => ({ state: structuredClone(current()), seq });
export const current = () => state ?? newInnings(1, 1);

export const ballsSince = async (matchId, since) =>
  (await q('SELECT data FROM balls WHERE match_id=$1 AND seq>$2 ORDER BY seq', [matchId, since])).map((r) => r.data);

// Rebuild the in-memory scoreboard after a restart.
export async function restore() {
  const rows = await q(
    `SELECT data FROM balls WHERE match_id=$1
       AND data->>'game' = (SELECT data->>'game' FROM balls WHERE match_id=$1 ORDER BY seq DESC LIMIT 1)
     ORDER BY seq`, [MATCH_ID]);
  state = null; seq = 0;
  for (const { data: b } of rows) {
    if (!state || state.innings !== b.innings) state = newInnings(b.game, b.innings, b.target);
    apply(state, b);
    seq = b.seq;
  }
}

// Balls are produced one at a time, so the timer and admin simulate can't collide.
export function exclusive(fn) {
  const job = queue.then(fn);
  queue = job.catch(() => {});
  return job;
}

export function bowl() {
  return exclusive(async () => {
    const s = structuredClone(nextState(state));
    const ball = makeBall(s, seq + 1);
    apply(s, ball);
    await q('INSERT INTO balls(match_id,seq,data) VALUES($1,$2,$3)', [MATCH_ID, ball.seq, ball]);
    state = s; seq = ball.seq; // commit only after the DB write succeeds
    for (const fn of listeners) fn(MATCH_ID, ball);
    return ball;
  });
}
