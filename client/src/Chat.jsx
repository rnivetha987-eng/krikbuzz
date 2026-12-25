import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';

const explain = (e) => (e.status === 422 ? 'That message was blocked for abusive language.'
  : e.status === 429 ? 'You are sending too fast. Wait a few seconds.' : e.message);

export default function Chat({ chat, addChat, session, openAuth, onLogout }) {
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const log = useRef(null);

  useEffect(() => { // stay at the bottom unless the fan scrolled up to read
    const el = log.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 120) el.scrollTop = el.scrollHeight;
  }, [chat.length]);
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, []);

  async function send(e) {
    e.preventDefault();
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true); setErr('');
    try {
      const { message } = await api('/api/matches/demo/chat', { method: 'POST', token: session.token, body: { text: t } });
      addChat(message); setText('');
    } catch (e2) { if (e2.status === 401) onLogout(); else setErr(explain(e2)); }
    finally { setBusy(false); }
  }

  return (
    <>
      <h2>Fan chat</h2>
      {chat.length === 0 && <p className="empty">No messages yet. Say something about the over.</p>}
      <ol className="chat-log" ref={log} role="log" aria-label="Chat messages" tabIndex={0}>
        {chat.map((m) => <li key={m.id}><strong>{m.user.name}</strong> {m.text}</li>)}
      </ol>
      {session ? (
        <form className="chat-form" onSubmit={send}>
          <label className="sr-only" htmlFor="chat-text">Message</label>
          <input id="chat-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} autoComplete="off" placeholder="Message the fans" />
          <button className="btn" disabled={busy || !text.trim()}>Send</button>
        </form>
      ) : (
        <div className="pad"><button className="btn" onClick={openAuth}>Log in to chat</button></div>
      )}
      <p role="alert" className="error small">{err}</p>
    </>
  );
}
