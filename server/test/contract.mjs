// Run against a started server (BALL_MS=300 makes it quick): node test/contract.mjs
import WebSocket from 'ws';
const BASE = process.env.BASE || 'http://localhost:3000';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, cond, extra = '') => { if (!cond) failed++; console.log(cond ? 'PASS' : 'FAIL', name, cond ? '' : extra); };
const call = async (method, path, token, body) => {
  const r = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const tag = Date.now();
const signup = async (n) => (await call('POST', '/api/auth/signup', null, { email: `${n}${tag}@t.com`, password: 'secret1', name: n })).body.token;
const [ann, bob, cat] = [await signup('Ann'), await signup('Bob'), await signup('Cat')];

check('predict needs login', (await call('POST', '/api/matches/demo/predictions', null, { innings: 1, over: 1, bucket: '0-5' })).status === 401);
check('bad bucket rejected', (await call('POST', '/api/matches/demo/predictions', ann, { innings: 1, over: 1, bucket: '7' })).status === 400);

const open = (await call('GET', '/api/matches/demo/predictions/next', ann)).body.open;
const r1 = await call('POST', '/api/matches/demo/predictions', ann, { ...open, bucket: '6-10' });
check('prediction accepted', r1.status === 201, JSON.stringify(r1));
check('second prediction same over rejected', (await call('POST', '/api/matches/demo/predictions', ann, { ...open, bucket: '0-5' })).status === 409);
check('wrong over (not next) rejected', (await call('POST', '/api/matches/demo/predictions', bob, { ...open, over: open.over + 3, bucket: '0-5' })).status === 409);

// wait for that over to start, then it must be locked for everyone
for (let i = 0; i < 100; i++) { await wait(200); const n = (await call('GET', '/api/matches/demo/predictions/next', bob)).body.open; if (n.over !== open.over || n.innings !== open.innings) break; }
const late = await call('POST', '/api/matches/demo/predictions', bob, { ...open, bucket: '0-5' });
check('locked once the over starts', late.status === 409, JSON.stringify(late));

let scored = false;
for (let i = 0; i < 80 && !scored; i++) {
  await wait(500);
  const lb = (await call('GET', '/api/matches/demo/leaderboard')).body.leaderboard;
  scored = lb.some((p) => p.name === 'Ann' && p.scored >= 1);
}
check('prediction scored after over, on leaderboard', scored);

// chat
const ws = new WebSocket(BASE.replace(/^http/, 'ws') + '/ws?matchId=demo&since=999999999');
const got = []; ws.on('message', (m) => got.push(JSON.parse(m)));
await new Promise((r) => ws.on('open', r));
const ok = await call('POST', '/api/matches/demo/chat', bob, { text: 'What a shot!' });
check('chat message accepted', ok.status === 201, JSON.stringify(ok));
await wait(300);
check('chat reaches websocket', got.some((m) => m.type === 'chat' && m.text === 'What a shot!'));
const abuse = await call('POST', '/api/matches/demo/chat', cat, { text: 'you stupid b1tch' });
check('abuse blocked with 422', abuse.status === 422, JSON.stringify(abuse));
const codes = []; for (let i = 0; i < 7; i++) codes.push((await call('POST', '/api/matches/demo/chat', ann, { text: `msg ${i}` })).status);
check('rate limit: 5 pass, then 429', codes.slice(0, 5).every((c) => c === 201) && codes[5] === 429, codes.join());
ws.close();

// AI: commentary for every ball, grounded answers, refusals
await wait(3000);
const cm = (await call('GET', '/api/matches/demo/commentary')).body.commentary;
const recent = cm.slice(-20, -4).map((c) => c.ballSeq);
check('commentary line for every recent ball (no gaps)', recent.length >= 10 && recent.every((v, i) => i === 0 || v === recent[i - 1] + 1), recent.join());
check('commentary is one short line', cm.every((c) => c.text && c.text.length <= 160 && !c.text.includes('\n')));
const top = await call('POST', '/api/matches/demo/ask', ann, { question: 'Who is the top scorer?' });
check('ask: top scorer answered', top.status === 200 && top.body.answerable === true && /\d+ runs/.test(top.body.answer), JSON.stringify(top));
const nope = await call('POST', '/api/matches/demo/ask', ann, { question: 'Who will win the next World Cup?' });
check('ask: refuses what data cannot answer', nope.body.answerable === false, JSON.stringify(nope));
check('ask: empty question rejected', (await call('POST', '/api/matches/demo/ask', ann, { question: '  ' })).status === 400);
const sum = (await call('GET', '/api/matches/demo/summary')).body;
check('summary: score, recent balls and lastSeq agree', sum.balls.length > 0 && sum.lastSeq === sum.balls.at(-1).seq && typeof sum.score.runs === 'number', JSON.stringify(sum).slice(0, 200));
const page = await fetch(BASE + '/');
check('web app is served at /', page.status === 200 && (await page.text()).includes('Krikbuzz'));
console.log('sources:', cm.reduce((a, c) => ({ ...a, [c.source]: (a[c.source] || 0) + 1 }), {}));
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
