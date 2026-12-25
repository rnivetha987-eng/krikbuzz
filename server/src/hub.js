import { WebSocketServer } from 'ws';
import { ballsSince, onBall, MATCH_ID } from './match.js';
import { subscribe } from './realtime.js';

export function attachHub(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });
  const clients = new Set();

  wss.on('connection', async (ws, req) => {
    const params = new URL(req.url, 'http://x').searchParams;
    const matchId = params.get('matchId');
    const since = Math.max(0, parseInt(params.get('since') ?? '0', 10) || 0);
    if (matchId !== MATCH_ID) return ws.close(1008, 'unknown match');

    // Register first and buffer live balls, so nothing falls between replay and live.
    const c = { ws, matchId, buffer: [] };
    clients.add(c);
    ws.on('close', () => clients.delete(c));
    ws.on('error', () => clients.delete(c));
    try {
      let last = since;
      const send = (b) => {
        if (b.seq > last && ws.readyState === ws.OPEN) { ws.send(JSON.stringify(b)); last = b.seq; }
      };
      (await ballsSince(matchId, since)).forEach(send);
      c.buffer.forEach(send);
      c.buffer = null;
    } catch (e) {
      console.error(e);
      ws.close(1011, 'replay failed');
    }
  });

  onBall((matchId, ball) => {
    const msg = JSON.stringify(ball);
    for (const c of clients) {
      if (c.matchId !== matchId) continue;
      if (c.buffer) c.buffer.push(ball);
      else if (c.ws.readyState === c.ws.OPEN) c.ws.send(msg);
    }
  });
  // chat and leaderboard updates (no seq; clients tell them apart by "type")
  subscribe((matchId, obj) => {
    const msg = JSON.stringify(obj);
    for (const c of clients) if (c.matchId === matchId && c.ws.readyState === c.ws.OPEN) c.ws.send(msg);
  });
  return wss;
}
