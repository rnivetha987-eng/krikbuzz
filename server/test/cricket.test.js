import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply, newInnings, nextState, scoreboard } from '../src/cricket.js';

const ball = (o) => ({ runs: 0, extra: null, extraRuns: 0, wicket: false, ...o });

test('wides add runs but not balls', () => {
  const s = apply(newInnings(1, 1), ball({ extra: 'wide', extraRuns: 1 }));
  assert.equal(scoreboard(s).overs, '0.0');
  assert.equal(s.runs, 1);
});

test('six legal balls make one over; run rate is correct', () => {
  const s = newInnings(1, 1);
  for (let i = 0; i < 6; i++) apply(s, ball({ runs: 2 }));
  assert.equal(scoreboard(s).overs, '1.0');
  assert.equal(scoreboard(s).runRate, 12);
});

test('10 wickets ends the innings and sets the target', () => {
  const s = apply(newInnings(1, 1), ball({ runs: 4 }));
  for (let i = 0; i < 10; i++) apply(s, ball({ wicket: true }));
  assert.equal(nextState(s).target, 5);
});
