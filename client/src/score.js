// The scoreboard is rebuilt on the client from the same balls the server stores.
const isLegal = (b) => b.extra !== 'wide' && b.extra !== 'noball';

export const fresh = (b) => ({
  game: b.game, innings: b.innings, battingTeam: b.battingTeam, target: b.target ?? null, runs: 0, wickets: 0, legal: 0,
});

export function applyBall(s, b) {
  const base = s && s.game === b.game && s.innings === b.innings ? s : fresh(b); // new innings starts from zero
  return {
    ...base,
    runs: base.runs + b.runs + b.extraRuns,
    wickets: base.wickets + (b.wicket ? 1 : 0),
    legal: base.legal + (isLegal(b) ? 1 : 0),
  };
}

export const fromServer = (sc) => ({
  game: sc.game, innings: sc.innings, battingTeam: sc.battingTeam, target: sc.target ?? null,
  runs: sc.runs, wickets: sc.wickets, legal: sc.legalBalls,
});

export const oversText = (legal) => `${Math.floor(legal / 6)}.${legal % 6}`;
export const runRate = (s) => (s.legal ? ((s.runs * 6) / s.legal).toFixed(2) : '0.00');
export const chase = (s) => (s.target == null ? null : { need: Math.max(0, s.target - s.runs), ballsLeft: Math.max(0, 120 - s.legal) });

export function chipOf(b) {
  if (b.wicket) return { label: 'W', kind: 'wicket', text: 'wicket' };
  if (b.extra === 'wide') return { label: 'Wd', kind: 'extra', text: 'wide' };
  if (b.extra === 'noball') return { label: 'Nb', kind: 'extra', text: 'no ball' };
  if (b.runs === 0) return { label: '•', kind: 'dot', text: 'dot ball' };
  if (b.runs === 4) return { label: '4', kind: 'four', text: 'four runs' };
  if (b.runs === 6) return { label: '6', kind: 'six', text: 'six runs' };
  return { label: String(b.runs), kind: 'run', text: `${b.runs} ${b.runs === 1 ? 'run' : 'runs'}` };
}

export function thisOver(balls) {
  const last = balls.at(-1);
  if (!last) return [];
  return balls.filter((b) => b.game === last.game && b.innings === last.innings && b.over === last.over);
}
