import { q } from './db.js';
import { onBall } from './match.js';
import { groqJson } from './llm.js';
import { createLimiter } from './ratelimit.js';
import { publish } from './realtime.js';

const SYSTEM = `You write live cricket commentary. Reply ONLY with JSON: {"line": string}.
Write ONE line, at most 20 words, about the single delivery described in the JSON.
Use only facts in the JSON. Never mention a score, total, statistic, record or player history, and never use a number that is not in the JSON.`;

// The model sees this delivery and nothing else, so it has no stats to invent.
export const ballFacts = (b) => ({
  over: b.over, ball: b.ball, batter: b.batter, bowler: b.bowler, battingTeam: b.battingTeam,
  runs: b.runs, extra: b.extra, extraRuns: b.extraRuns, wicket: b.wicket,
});

// Deterministic line, used when the AI is slow, rate-limited, down, or says something untrue.
export function templateLine(b) {
  if (b.wicket) return `OUT! ${b.bowler} strikes and ${b.batter} has to walk back.`;
  if (b.extra === 'wide') return `Wide from ${b.bowler}, an extra run for ${b.battingTeam}.`;
  if (b.extra === 'noball') return `No-ball from ${b.bowler}, an extra run for ${b.battingTeam}.`;
  if (b.runs === 6) return `${b.batter} sends ${b.bowler} into the stands for SIX!`;
  if (b.runs === 4) return `FOUR! ${b.batter} finds the boundary off ${b.bowler}.`;
  if (b.runs === 0) return `Dot ball. ${b.bowler} keeps ${b.batter} quiet.`;
  if (b.runs === 1) return `${b.batter} nudges a single off ${b.bowler}.`;
  return `${b.batter} picks up ${b.runs} runs off ${b.bowler}.`;
}

// Guardrail: reject any AI line that contradicts the ball data.
export function validLine(line, b) {
  if (typeof line !== 'string') return false;
  const t = line.trim();
  if (!t || t.length > 160 || t.includes('\n')) return false;
  const allowed = new Set([b.runs, b.extraRuns, b.over, b.ball].map(String));
  if ((t.match(/\d+/g) ?? []).some((n) => !allowed.has(n))) return false;
  if (/\bfour\b/i.test(t) && b.runs !== 4) return false;
  if (/\bsix\b/i.test(t) && b.runs !== 6) return false;
  if (!b.wicket && /\b(is out|gets out|given out|dismissed|lbw|stumped|clean bowled|walks back|caught (behind|out))\b/i.test(t)) return false;
  if (b.wicket && /\b(no wicket|not out)\b/i.test(t)) return false;
  return true;
}

const limiter = createLimiter(Number(process.env.AI_RPM) || 20, 60_000);
let coolUntil = 0; // after a 429 from the provider we stop calling it for a minute
const defaultAllow = () => Date.now() >= coolUntil && !!process.env.GROQ_API_KEY && limiter.hit('ai') === 0;

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

export async function generate(ball, { llm = groqJson, timeoutMs = 4000, allow = defaultAllow } = {}) {
  if (allow()) {
    try {
      const r = await withTimeout(llm(SYSTEM, JSON.stringify(ballFacts(ball)), { timeoutMs }), timeoutMs + 500);
      if (validLine(r?.line, ball)) return { text: r.line.trim(), source: 'ai' };
    } catch (e) {
      if (String(e.message).includes('429')) coolUntil = Date.now() + 60_000;
      console.error('commentary AI failed:', e.message);
    }
  }
  return { text: templateLine(ball), source: 'template' };
}

async function run(matchId, ball) {
  const { text, source } = await generate(ball);
  await q(`INSERT INTO commentary(match_id,ball_seq,text,source) VALUES($1,$2,$3,$4)
           ON CONFLICT DO NOTHING`, [matchId, ball.seq, text, source]);
  publish(matchId, { type: 'commentary', ballSeq: ball.seq, text, source });
}

// Fire-and-forget: the listener returns immediately, so the live feed never waits for the AI.
export function startCommentary() {
  onBall((matchId, ball) => { run(matchId, ball).catch((e) => console.error('commentary failed', e)); });
}

export async function commentaryList(req, res) {
  const since = parseInt(req.query.since, 10);
  const rows = Number.isFinite(since)
    ? await q(`SELECT ball_seq, text, source FROM commentary WHERE match_id=$1 AND ball_seq>$2
               ORDER BY ball_seq LIMIT 200`, [req.params.id, since])
    : await q(`SELECT * FROM (SELECT ball_seq, text, source FROM commentary WHERE match_id=$1
               ORDER BY ball_seq DESC LIMIT 50) x ORDER BY ball_seq`, [req.params.id]);
  res.json({ commentary: rows.map((r) => ({ ballSeq: r.ball_seq, text: r.text, source: r.source })) });
}
