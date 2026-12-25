import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { applyBall, fromServer } from './score.js';

const wsUrl = (since) => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?matchId=demo&since=${since}`;

// One hook owns the live connection. On every reconnect it sends the last seq it saw,
// so the server replays exactly the balls that were missed, in order, before live ones.
export function useMatch() {
  const [load, setLoad] = useState({ state: 'loading', error: '' });
  const [match, setMatch] = useState(null);
  const [score, setScore] = useState(null);
  const [balls, setBalls] = useState([]);
  const [lines, setLines] = useState({});
  const [chat, setChat] = useState([]);
  const [lbTick, setLbTick] = useState(0);
  const [conn, setConn] = useState('connecting');
  const [announce, setAnnounce] = useState('');
  const [startSeq, setStartSeq] = useState(0);
  const lastSeq = useRef(0);
  const ws = useRef(null);
  const retry = useRef({ n: 0, t: null });
  const alive = useRef(false);
  const ready = useRef(false);

  const addChat = useCallback((m) => setChat((p) => (p.some((x) => x.id === m.id) ? p : [...p, m].slice(-100))), []);

  const onMessage = useCallback((m) => {
    if (m.type === 'ball') {
      if (m.seq <= lastSeq.current) return; // already seen
      lastSeq.current = m.seq;
      setBalls((p) => [...p, m].slice(-60));
      setScore((s) => applyBall(s, m));
      if (m.wicket) setAnnounce(`Wicket. ${m.batter} is out.`);
      else if (m.runs === 6) setAnnounce(`Six by ${m.batter}.`);
      else if (m.runs === 4) setAnnounce(`Four by ${m.batter}.`);
    } else if (m.type === 'commentary') setLines((p) => ({ ...p, [m.ballSeq]: m.text }));
    else if (m.type === 'chat') addChat(m);
    else if (m.type === 'leaderboard') setLbTick((t) => t + 1);
  }, [addChat]);

  const connect = useCallback(() => {
    clearTimeout(retry.current.t);
    if (!ready.current || (ws.current && ws.current.readyState <= 1)) return;
    const sock = new WebSocket(wsUrl(lastSeq.current));
    ws.current = sock;
    sock.onopen = () => { retry.current.n = 0; setConn('live'); };
    sock.onmessage = (e) => { try { onMessage(JSON.parse(e.data)); } catch { /* ignore malformed */ } };
    sock.onclose = () => {
      if (ws.current !== sock) return;
      ws.current = null;
      if (!alive.current) return;
      setConn('reconnecting');
      retry.current.t = setTimeout(connect, Math.min(8000, 500 * 2 ** retry.current.n++));
    };
    sock.onerror = () => sock.close();
  }, [onMessage]);

  const start = useCallback(async () => {
    setLoad({ state: 'loading', error: '' });
    try {
      const [sum, hist] = await Promise.all([api('/api/matches/demo/summary'), api('/api/matches/demo/chat')]);
      lastSeq.current = sum.lastSeq;
      setStartSeq(sum.lastSeq);
      setMatch(sum.match);
      setScore(fromServer(sum.score));
      setBalls(sum.balls);
      setLines(Object.fromEntries(sum.commentary.map((c) => [c.ballSeq, c.text])));
      setChat(hist.messages);
      ready.current = true;
      setLoad({ state: 'ready', error: '' });
      connect();
    } catch (e) {
      setLoad({ state: 'error', error: e.message });
    }
  }, [connect]);

  useEffect(() => {
    alive.current = true;
    start();
    const wake = () => { if (!document.hidden && !ws.current) connect(); }; // phones drop sockets when sleeping
    window.addEventListener('online', wake);
    document.addEventListener('visibilitychange', wake);
    return () => {
      alive.current = false;
      clearTimeout(retry.current.t);
      window.removeEventListener('online', wake);
      document.removeEventListener('visibilitychange', wake);
      ws.current?.close();
    };
  }, [start, connect]);

  return { load, retry: start, match, score, balls, lines, chat, addChat, lbTick, conn, announce, startSeq, lastSeq: balls.at(-1)?.seq ?? 0 };
}
