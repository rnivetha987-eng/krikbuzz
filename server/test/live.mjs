// Run against a started server: 50 clients + reconnect replay.
import WebSocket from 'ws';
const BASE = process.env.BASE || 'http://localhost:3000';
const open = (since) => {
  const ws = new WebSocket(`${BASE.replace(/^http/, 'ws')}/ws?matchId=demo&since=${since}`), seqs = [];
  ws.on('message', (m) => { const x = JSON.parse(m); if (x.type === 'ball') seqs.push(x.seq); }); // chat/commentary share the socket
  return { ws, seqs };
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (s, from) => s.length > 0 && s.every((v, i) => v === from + i + 1);

const head = (await (await fetch(`${BASE}/api/matches/demo/balls`)).json()).balls.at(-1)?.seq ?? 0;
const clients = Array.from({ length: 50 }, () => open(head));
await wait(3000);
console.log('50 clients in order:', clients.every((c) => ok(c.seqs, head)));
const last = clients[0].seqs.at(-1);
clients.forEach((c) => c.ws.close());
await wait(2000);
const again = open(last);
await wait(1000);
console.log('reconnect no gaps:', ok(again.seqs, last), again.seqs);
again.ws.close();
