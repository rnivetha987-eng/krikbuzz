import { q } from './db.js';
import { current, exclusive, onBall, MATCH_ID } from './match.js';
import { openOver, isLegal } from './cricket.js';
import { publish } from './realtime.js';

export const BUCKETS = ['0-5', '6-10', '11+'];
export const bucketOf = (runs) => (runs <= 5 ? 0 : runs <= 10 ? 1 : 2);
export const pointsFor = (predicted, actual) => {
  const d = Math.abs(predicted - actual);
  return d === 0 ? 10 : d === 1 ? 3 : 0; // right bucket 10, neighbouring bucket 3
};

export async function nextPrediction(req, res) {
  const open = openOver(current());
  const [mine] = await q(
    `SELECT bucket FROM predictions WHERE match_id=$1 AND user_id=$2 AND game=$3 AND innings=$4 AND over=$5`,
    [req.params.id, req.user.id, open.game, open.innings, open.over]);
  res.json({ open, buckets: BUCKETS, mine: mine ? BUCKETS[mine.bucket] : null });
}

export async function predict(req, res) {
  const { innings, over, bucket } = req.body ?? {};
  const b = BUCKETS.indexOf(bucket);
  if (![1, 2].includes(innings) || !Number.isInteger(over) || over < 1 || over > 20 || b < 0)
    return res.status(400).json({ error: 'innings (1-2), over (1-20) and bucket (0-5, 6-10, 11+) required' });

  // Runs inside the ball queue: a delivery can't land between the lock check and the insert.
  const result = await exclusive(async () => {
    const open = openOver(current());
    if (open.innings !== innings || open.over !== over)
      return { status: 409, body: { error: 'predictions are closed for that over', open } };
    const [row] = await q(
      `INSERT INTO predictions(match_id,user_id,game,innings,over,bucket) VALUES($1,$2,$3,$4,$5,$6)
       ON CONFLICT (match_id,user_id,game,innings,over) DO NOTHING RETURNING id`,
      [req.params.id, req.user.id, open.game, innings, over, b]);
    if (!row) return { status: 409, body: { error: 'you already predicted this over' } };
    return { status: 201, body: { prediction: { game: open.game, innings, over, bucket } } };
  });
  res.status(result.status).json(result.body);
}

export async function topPlayers(matchId, limit = 50) {
  const rows = await q(
    `SELECT u.id, u.name, COALESCE(SUM(p.points),0)::int AS points,
            COUNT(p.points)::int AS scored, COUNT(*)::int AS predictions
     FROM predictions p JOIN users u ON u.id = p.user_id
     WHERE p.match_id=$1 GROUP BY u.id, u.name
     ORDER BY points DESC, u.name LIMIT $2`, [matchId, limit]);
  let rank = 0;
  return rows.map((r, i) => {
    if (i === 0 || r.points < rows[i - 1].points) rank = i + 1;
    return { rank, userId: r.id, name: r.name, points: r.points, scored: r.scored, predictions: r.predictions };
  });
}

export const leaderboard = async (req, res) => res.json({ leaderboard: await topPlayers(req.params.id) });

async function settleOver(matchId, game, innings, over, inningsEnded) {
  const [{ runs }] = await q(
    `SELECT COALESCE(SUM((data->>'runs')::int + (data->>'extraRuns')::int),0)::int AS runs FROM balls
     WHERE match_id=$1 AND data->>'game'=$2 AND data->>'innings'=$3 AND data->>'over'=$4`,
    [matchId, String(game), String(innings), String(over)]);
  const actual = bucketOf(runs);
  // points IS NULL makes this safe to run twice
  const scored = await q(
    `UPDATE predictions SET points = CASE ABS(bucket-$5) WHEN 0 THEN 10 WHEN 1 THEN 3 ELSE 0 END
     WHERE match_id=$1 AND game=$2 AND innings=$3 AND over=$4 AND points IS NULL RETURNING id`,
    [matchId, game, innings, over, actual]);
  let voided = [];
  if (inningsEnded) // innings ended early: predictions for overs that never happen are cancelled
    voided = await q(
      `DELETE FROM predictions WHERE match_id=$1 AND game=$2 AND innings=$3 AND over>$4 AND points IS NULL RETURNING id`,
      [matchId, game, innings, over]);
  if (scored.length || voided.length)
    publish(matchId, { type: 'leaderboard', leaderboard: await topPlayers(matchId, 10) });
}

export function startSettlement() {
  onBall((matchId, ball) => {
    const ended = current().done; // read now, before the next ball changes it
    if ((isLegal(ball) && ball.ball === 6) || ended)
      settleOver(matchId, ball.game, ball.innings, ball.over, ended).catch((e) => console.error('settle failed', e));
  });
}
