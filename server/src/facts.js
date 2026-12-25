import { isLegal } from './cricket.js';

const overs = (legal) => `${Math.floor(legal / 6)}.${legal % 6}`;
const get = (m, k, init) => { if (!m.has(k)) m.set(k, init()); return m.get(k); };

// Everything "Ask the match" is allowed to say is computed here, from the stored balls of one game.
export function buildFacts(balls) {
  if (!balls.length) return null;
  const byInnings = new Map();
  for (const b of balls) {
    const inn = get(byInnings, b.innings, () => ({
      innings: b.innings, battingTeam: b.battingTeam, target: b.target, runs: 0, wickets: 0, legal: 0,
      wides: 0, noBalls: 0, fours: 0, sixes: 0, batters: new Map(), bowlers: new Map(), overRuns: new Map(), fall: [],
    }));
    const total = b.runs + b.extraRuns;
    inn.runs += total;
    if (isLegal(b)) inn.legal++;
    if (b.extra === 'wide') inn.wides++;
    if (b.extra === 'noball') inn.noBalls++;
    if (b.runs === 4) inn.fours++;
    if (b.runs === 6) inn.sixes++;
    inn.overRuns.set(b.over, (inn.overRuns.get(b.over) ?? 0) + total);

    const bat = get(inn.batters, b.batter, () => ({ name: b.batter, runs: 0, balls: 0, fours: 0, sixes: 0, dismissed: false }));
    bat.runs += b.runs;
    if (b.extra !== 'wide') bat.balls++;
    if (b.runs === 4) bat.fours++;
    if (b.runs === 6) bat.sixes++;

    const bowl = get(inn.bowlers, b.bowler, () => ({ name: b.bowler, legal: 0, runs: 0, wickets: 0 }));
    bowl.runs += total;
    if (isLegal(b)) bowl.legal++;
    if (b.wicket) {
      bat.dismissed = true; bowl.wickets++; inn.wickets++;
      inn.fall.push({ wicket: inn.wickets, teamRuns: inn.runs, over: b.over, ball: b.ball, batter: b.batter, bowler: b.bowler });
    }
  }

  const innings = [...byInnings.values()].map((i) => {
    const batters = [...i.batters.values()].sort((a, b) => b.runs - a.runs);
    const bowlers = [...i.bowlers.values()].map((x) => ({ name: x.name, overs: overs(x.legal), runs: x.runs, wickets: x.wickets }))
      .sort((a, b) => b.wickets - a.wickets);
    const best = [...i.overRuns.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
    return {
      innings: i.innings, battingTeam: i.battingTeam, runs: i.runs, wickets: i.wickets, overs: overs(i.legal),
      runRate: i.legal ? Number((i.runs * 6 / i.legal).toFixed(2)) : 0, target: i.target,
      extras: { wides: i.wides, noBalls: i.noBalls }, fours: i.fours, sixes: i.sixes,
      batters, bowlers, fallOfWickets: i.fall, highestScoringOver: { over: best[0], runs: best[1] },
      finished: i.wickets >= 10 || i.legal >= 120 || (i.target !== null && i.runs >= i.target),
    };
  });

  const allBat = innings.flatMap((i) => i.batters.map((b) => ({ ...b, team: i.battingTeam })));
  const topScorer = allBat.sort((a, b) => b.runs - a.runs)[0];
  const mostWickets = innings.flatMap((i) => i.bowlers).sort((a, b) => b.wickets - a.wickets)[0];
  return {
    note: 'Ball-by-ball data of the current game of the demo match only.',
    game: balls[0].game, innings,
    topScorer: topScorer && { name: topScorer.name, team: topScorer.team, runs: topScorer.runs, balls: topScorer.balls },
    mostWickets: mostWickets && { name: mostWickets.name, wickets: mostWickets.wickets },
  };
}
