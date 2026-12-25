import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { signup, login, requireRole, optionalAuth } from './auth.js';
import { ballsSince, bowl, current, snapshot, MATCH_ID } from './match.js';
import { q } from './db.js';
import { scoreboard } from './cricket.js';
import { predict, nextPrediction, leaderboard } from './predictions.js';
import { postChat, chatHistory } from './chat.js';
import { commentaryList } from './commentary.js';
import { ask } from './ask.js';

export const app = express();
app.set('trust proxy', 1); // behind a host's proxy, req.ip is the real client
app.use(express.json({ limit: '10kb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.post('/api/auth/signup', signup);
app.post('/api/auth/login', login);

const TITLE = 'Chennai Chargers vs Mumbai Mariners';
app.get('/api/matches', (req, res) =>
  res.json({ matches: [{ id: MATCH_ID, title: TITLE, status: 'live', score: scoreboard(current()) }] }));

app.param('id', (req, res, next, id) =>
  id === MATCH_ID ? next() : res.status(404).json({ error: 'match not found' }));

// Everything a client needs to paint the screen, consistent with one point in the ball sequence.
app.get('/api/matches/:id/summary', async (req, res) => {
  const { state, seq } = snapshot();
  const rows = await q('SELECT data FROM balls WHERE match_id=$1 AND seq<=$2 ORDER BY seq DESC LIMIT 36', [req.params.id, seq]);
  const balls = rows.map((r) => r.data).reverse();
  const lines = balls.length
    ? await q('SELECT ball_seq, text FROM commentary WHERE match_id=$1 AND ball_seq BETWEEN $2 AND $3 ORDER BY ball_seq',
        [req.params.id, balls[0].seq, seq]) : [];
  res.json({
    match: { id: MATCH_ID, title: TITLE }, score: scoreboard(state), balls, lastSeq: seq,
    commentary: lines.map((l) => ({ ballSeq: l.ball_seq, text: l.text })),
  });
});

app.get('/api/matches/:id/balls', async (req, res) => {
  const since = Math.max(0, parseInt(req.query.since ?? '0', 10) || 0);
  res.json({ balls: await ballsSince(req.params.id, since) });
});

app.get('/api/matches/:id/predictions/next', requireRole(), nextPrediction);
app.post('/api/matches/:id/predictions', requireRole(), predict);
app.get('/api/matches/:id/leaderboard', leaderboard);
app.get('/api/matches/:id/chat', chatHistory);
app.post('/api/matches/:id/chat', requireRole(), postChat);

app.get('/api/matches/:id/commentary', commentaryList);
app.post('/api/matches/:id/ask', optionalAuth, ask);

app.post('/api/matches/:id/simulate', requireRole('admin'), async (req, res) =>
  res.json({ ball: await bowl() }));

app.use('/api', (req, res) => res.status(404).json({ error: 'not found' }));

// The built web app (client/ builds into server/public)
const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public');
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
  app.get(/^\/(?!api|ws).*/, (req, res) => res.sendFile(path.join(publicDir, 'index.html')));
}

app.use((err, req, res, next) => {
  if (!err.status) console.error(err);
  res.status(err.status ?? 500).json({ error: err.status ? 'bad request' : 'server error' });
});
