import { q } from './db.js';
import { createLimiter } from './ratelimit.js';
import { moderate } from './moderation.js';
import { publish } from './realtime.js';

const limiter = createLimiter(5, 10_000); // 5 messages per 10 seconds per fan
setInterval(() => limiter.prune(), 60_000).unref();

export async function postChat(req, res) {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > 300) return res.status(400).json({ error: 'text must be 1-300 characters' });

  const wait = limiter.hit(req.user.id); // every attempt counts, blocked or not
  if (wait) {
    res.set('Retry-After', String(Math.ceil(wait / 1000)));
    return res.status(429).json({ error: 'too many messages, slow down' });
  }
  const verdict = await moderate(text);
  if (!verdict.allowed) return res.status(422).json({ error: 'message blocked by moderation', reason: verdict.reason });

  const [u] = await q('SELECT name FROM users WHERE id=$1', [req.user.id]);
  const [row] = await q(
    'INSERT INTO chat_messages(match_id,user_id,name,text) VALUES($1,$2,$3,$4) RETURNING id, created_at',
    [req.params.id, req.user.id, u.name, text]);
  const message = { type: 'chat', id: row.id, user: { id: req.user.id, name: u.name }, text, at: row.created_at };
  publish(req.params.id, message);
  res.status(201).json({ message });
}

export async function chatHistory(req, res) {
  const rows = await q(
    `SELECT id, user_id, name, text, created_at FROM chat_messages
     WHERE match_id=$1 ORDER BY id DESC LIMIT 50`, [req.params.id]);
  res.json({ messages: rows.reverse().map((r) => ({
    type: 'chat', id: r.id, user: { id: r.user_id, name: r.name }, text: r.text, at: r.created_at })) });
}
