import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply, newInnings, openOver } from '../src/cricket.js';
import { bucketOf, pointsFor } from '../src/predictions.js';
import { createLimiter } from '../src/ratelimit.js';
import { moderate, localCheck } from '../src/moderation.js';

const ball = (o) => ({ runs: 0, extra: null, extraRuns: 0, wicket: false, ...o });

test('buckets and scoring: 10 exact, 3 neighbour, 0 otherwise', () => {
  assert.deepEqual([0, 5, 6, 10, 11, 30].map(bucketOf), [0, 0, 1, 1, 2, 2]);
  assert.equal(pointsFor(1, 1), 10);
  assert.equal(pointsFor(0, 1), 3);
  assert.equal(pointsFor(2, 1), 3);
  assert.equal(pointsFor(0, 2), 0);
});

test('open over: next over until it starts, wides count as started', () => {
  const s = newInnings(1, 1);
  assert.deepEqual(openOver(s), { game: 1, innings: 1, over: 1 });
  apply(s, ball({ extra: 'wide', extraRuns: 1 }));
  assert.equal(openOver(s).over, 2); // over 1 has started, so it is locked
  for (let i = 0; i < 6; i++) apply(s, ball());
  assert.equal(openOver(s).over, 2); // over 1 finished, over 2 not started
  apply(s, ball());
  assert.equal(openOver(s).over, 3);
});

test('after the final over the next prediction is over 1 of the next innings', () => {
  const s = newInnings(1, 1);
  for (let i = 0; i < 114; i++) apply(s, ball());
  apply(s, ball());
  assert.deepEqual(openOver(s), { game: 1, innings: 2, over: 1 });
});

test('rate limit: 5 per 10 seconds, then free again', () => {
  let t = 0;
  const l = createLimiter(5, 10_000, () => t);
  for (let i = 0; i < 5; i++) assert.equal(l.hit('a'), 0);
  assert.ok(l.hit('a') > 0);
  assert.equal(l.hit('b'), 0);
  t = 10_001;
  assert.equal(l.hit('a'), 0);
});

test('moderation: word list, disguised words, no false positives, LLM verdict', async () => {
  assert.ok(localCheck('you are a b1tch'));
  assert.ok(localCheck('FUUUCK this umpire'));
  assert.ok(localCheck('i will kill you'));
  assert.ok(!localCheck('Dhoni finishes it off, what a classic hit!'));
  assert.ok(!localCheck('class assess the Scunthorpe problem'));
  assert.equal((await moderate('lovely over', async () => ({ abusive: false }))).allowed, true);
  assert.equal((await moderate('subtle insult', async () => ({ abusive: true, reason: 'harassment' }))).allowed, false);
  assert.equal((await moderate('hello', async () => { throw new Error('down'); })).allowed, true);
});
