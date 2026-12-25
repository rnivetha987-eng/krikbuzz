import { test } from 'node:test';
import assert from 'node:assert/strict';
import { templateLine, validLine, generate } from '../src/commentary.js';
import { buildFacts } from '../src/facts.js';
import { answerQuestion, numbersGrounded, ruleAnswer, REFUSAL } from '../src/ask.js';

const mk = (o) => ({ game: 1, innings: 1, over: 1, ball: 1, target: null, battingTeam: 'Chennai Chargers',
  batter: 'Arun', bowler: 'Omkar', runs: 0, extra: null, extraRuns: 0, wicket: false, ...o });

test('commentary guardrail rejects lines that contradict the ball', () => {
  const four = mk({ runs: 4 });
  assert.ok(validLine('Arun drives it through the covers for FOUR!', four));
  assert.ok(!validLine('Arun hits a huge six!', four));            // wrong shot
  assert.ok(!validLine('Arun reaches 50 with that boundary', four)); // invented number
  assert.ok(!validLine('Arun is out, lbw!', four));                 // invented wicket
  assert.ok(!validLine('a\nb', four));
  assert.ok(validLine('Bowled him! Arun has to go.', mk({ wicket: true })));
  assert.ok(templateLine(mk({ runs: 6 })).includes('SIX'));
  for (const b of [mk({}), mk({ runs: 1 }), mk({ runs: 3 }), mk({ extra: 'wide', extraRuns: 1 }), mk({ wicket: true })])
    assert.ok(validLine(templateLine(b), b), templateLine(b));
});

test('commentary never waits on a hanging AI: template within the timeout', async () => {
  const t0 = Date.now();
  const r = await generate(mk({ runs: 2 }), { llm: () => new Promise(() => {}), timeoutMs: 50, allow: () => true });
  assert.equal(r.source, 'template');
  assert.ok(Date.now() - t0 < 1000);
});

test('commentary uses a valid AI line, falls back on an invalid one', async () => {
  const b = mk({ runs: 1 });
  assert.equal((await generate(b, { llm: async () => ({ line: 'Arun taps a quick single.' }), allow: () => true })).source, 'ai');
  assert.equal((await generate(b, { llm: async () => ({ line: 'Arun has scored 87 today.' }), allow: () => true })).source, 'template');
});

const balls = [
  mk({ seq: 1, runs: 4 }), mk({ seq: 2, runs: 6 }), mk({ seq: 3, runs: 1, batter: 'Bala' }),
  mk({ seq: 4, wicket: true, batter: 'Bala' }), mk({ seq: 5, extra: 'wide', extraRuns: 1, batter: 'Charan' }),
];

test('facts are computed from balls', () => {
  const f = buildFacts(balls);
  const i = f.innings[0];
  assert.equal(i.runs, 12); assert.equal(i.wickets, 1); assert.equal(i.overs, '0.4');
  assert.deepEqual(f.topScorer, { name: 'Arun', team: 'Chennai Chargers', runs: 10, balls: 2 });
  assert.deepEqual(f.mostWickets, { name: 'Omkar', wickets: 1 });
  assert.equal(i.extras.wides, 1);
});

test('ask: grounded AI answer is used, invented number is rejected, refusal honoured', async () => {
  const good = await answerQuestion('who is the top scorer?', balls, async () => ({ answerable: true, answer: 'Arun is the top scorer with 10 runs.' }));
  assert.equal(good.source, 'ai');
  const invented = await answerQuestion('who is the top scorer?', balls, async () => ({ answerable: true, answer: 'Arun has 87 runs.' }));
  assert.equal(invented.source, 'rules');
  assert.ok(invented.answer.includes('10 runs') && !invented.answer.includes('87'));
  const refused = await answerQuestion('who will win?', balls, async () => ({ answerable: false, answer: '' }));
  assert.deepEqual([refused.answerable, refused.answer], [false, REFUSAL]);
  const down = await answerQuestion('top scorer?', balls, async () => { throw new Error('down'); });
  assert.equal(down.source, 'rules');
});

test('ask without AI: answers known questions, refuses the rest', async () => {
  const f = buildFacts(balls);
  assert.ok(ruleAnswer('How many sixes?', f).includes('1 sixes'));
  assert.equal(ruleAnswer("What is Kohli's career average?", f), null);
  assert.equal((await answerQuestion('Who will win the World Cup?', balls, async () => null)).answerable, false);
  assert.equal((await answerQuestion('anything', [], async () => null)).answerable, false);
  assert.ok(numbersGrounded('10 runs off 2 balls', f) && !numbersGrounded('99 runs', f));
});
