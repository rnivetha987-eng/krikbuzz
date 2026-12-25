import { test } from 'node:test';
import assert from 'node:assert/strict';

test('falls through to the next model when one hits its daily limit, and remembers it', async () => {
  process.env.GROQ_API_KEY = 'x';
  process.env.GROQ_MODEL = 'm1,m2';
  const { groqJson, _resetForTests } = await import('../src/llm.js');
  _resetForTests();
  const calls = [];
  globalThis.fetch = async (u, o) => {
    const model = JSON.parse(o.body).model; calls.push(model);
    return model === 'm1'
      ? { ok: false, status: 429, headers: new Headers(), text: async () => 'Rate limit on requests per day (RPD)' }
      : { ok: true, json: async () => ({ choices: [{ message: { content: '{"line":"hi"}' } }] }) };
  };
  assert.deepEqual(await groqJson('s', 'u'), { line: 'hi' });
  await groqJson('s', 'u');
  assert.deepEqual(calls, ['m1', 'm2', 'm2']); // m1 is skipped the second time
});

test('network errors are not retried on other models', async () => {
  process.env.GROQ_MODEL = 'a,b';
  const { groqJson, _resetForTests } = await import('../src/llm.js');
  _resetForTests();
  let n = 0;
  globalThis.fetch = async () => { n++; throw new Error('fetch failed'); };
  await assert.rejects(groqJson('s', 'u'), /fetch failed/);
  assert.equal(n, 1);
});
