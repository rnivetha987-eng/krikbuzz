// Minimal Groq client (OpenAI-compatible). Returns null when no key is configured.
// GROQ_MODEL can list several models, comma separated. Each model has its own free quota,
// so when one is rate-limited (429) or missing (404) we skip it for a while and try the next.
export const DEFAULT_MODEL = 'openai/gpt-oss-20b';
const cooling = new Map(); // model -> time (ms) until we try it again

async function callModel(model, key, system, user, timeoutMs) {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      temperature: 0,
      response_format: { type: 'json_object' },
      ...(model.includes('gpt-oss') && { reasoning_effort: 'low' }), // keep reasoning models fast
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const body = (await res.text().catch(() => '')).slice(0, 200);
    const err = new Error(`groq ${res.status} (model ${model}): ${body}`);
    err.status = res.status;
    const retry = Number(res.headers?.get?.('retry-after'));
    err.coolMs = res.status === 404 || /per day|\(RPD\)/i.test(body) ? 3_600_000 : (retry > 0 ? retry * 1000 : 60_000);
    throw err;
  }
  return JSON.parse((await res.json()).choices[0].message.content);
}

export async function groqJson(system, user, { timeoutMs = 4000 } = {}) {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  const models = (process.env.GROQ_MODEL || DEFAULT_MODEL).split(',').map((m) => m.trim()).filter(Boolean);
  let last;
  for (const model of models) {
    if ((cooling.get(model) ?? 0) > Date.now()) continue;
    try {
      return await callModel(model, key, system, user, timeoutMs);
    } catch (e) {
      last = e;
      if (e.status !== 429 && e.status !== 404) throw e; // network errors etc: do not burn through models
      cooling.set(model, Date.now() + e.coolMs);
    }
  }
  throw last ?? new Error('groq 429: every configured model is cooling down');
}

export const _resetForTests = () => cooling.clear();
