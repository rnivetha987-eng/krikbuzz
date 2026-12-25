import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyBall, oversText, runRate, chase, chipOf, thisOver, fromServer } from '../src/score.js';

const b = (o) => ({ game: 1, innings: 1, over: 1, ball: 1, battingTeam: 'Chennai Chargers', target: null, runs: 0, extra: null, extraRuns: 0, wicket: false, ...o });

test('wides add runs but are not legal balls; wickets count', () => {
  let s = null;
  for (const x of [b({ runs: 4 }), b({ extra: 'wide', extraRuns: 1 }), b({ wicket: true })]) s = applyBall(s, x);
  assert.deepEqual([s.runs, s.wickets, s.legal], [5, 1, 2]);
  assert.equal(oversText(14), '2.2');
  assert.equal(runRate(s), '15.00');
});

test('a new innings resets the score; the chase is computed from the target', () => {
  let s = applyBall(null, b({ runs: 6 }));
  s = applyBall(s, b({ innings: 2, target: 10, runs: 2 }));
  assert.deepEqual([s.innings, s.runs, s.target], [2, 2, 10]);
  assert.deepEqual(chase(s), { need: 8, ballsLeft: 119 });
  assert.equal(chase(applyBall(null, b({}))), null);
});

test('chips and this-over', () => {
  assert.equal(chipOf(b({ runs: 6 })).kind, 'six');
  assert.equal(chipOf(b({ wicket: true })).label, 'W');
  const balls = [b({ over: 1, seq: 1 }), b({ over: 2, seq: 2 }), b({ over: 2, seq: 3, extra: 'wide' })];
  assert.deepEqual(thisOver(balls).map((x) => x.seq), [2, 3]);
});

test('server score converts to client score', () => {
  const s = fromServer({ game: 1, innings: 1, battingTeam: 'X', target: null, runs: 9, wickets: 1, legalBalls: 8 });
  assert.equal(oversText(s.legal), '1.2');
});
