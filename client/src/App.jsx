import { useCallback, useRef, useState } from 'react';
import { useMatch } from './useMatch.js';
import Scoreboard from './Scoreboard.jsx';
import Feed from './Feed.jsx';
import Predict from './Predict.jsx';
import Ranks from './Ranks.jsx';
import Chat from './Chat.jsx';
import Ask from './Ask.jsx';
import AuthDialog from './AuthDialog.jsx';

const TABS = [['live', 'Live'], ['predict', 'Predict'], ['ranks', 'Ranks'], ['chat', 'Chat'], ['ask', 'Ask']];
const CONN = { live: 'Live', connecting: 'Connecting…', reconnecting: 'Reconnecting…' };
const stored = () => { try { return JSON.parse(localStorage.getItem('kb_session')); } catch { return null; } };

export default function App() {
  const m = useMatch();
  const [tab, setTab] = useState('live');
  const [session, setSession] = useState(stored);
  const [authOpen, setAuthOpen] = useState(false);
  const tabRefs = useRef({});

  const save = useCallback((s) => {
    setSession(s);
    try { if (s) localStorage.setItem('kb_session', JSON.stringify(s)); else localStorage.removeItem('kb_session'); } catch { /* private mode */ }
  }, []);
  const logout = useCallback(() => save(null), [save]);
  const openAuth = useCallback(() => setAuthOpen(true), []);

  function onKeys(e) { // arrow keys move between tabs
    const i = TABS.findIndex(([id]) => id === tab);
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const id = TABS[(next + TABS.length) % TABS.length][0];
    setTab(id);
    tabRefs.current[id]?.focus();
  }

  const ready = m.load.state === 'ready';
  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>Krikbuzz Live</h1>
          <p className="sub">{m.match?.title ?? 'Live match centre'}</p>
        </div>
        <div className="top-right">
          <p className="conn" data-state={m.conn} role="status">{CONN[m.conn]}</p>
          {session
            ? <button className="link" onClick={logout} aria-label={`Log out ${session.user.name}`}>Log out</button>
            : <button className="link" onClick={openAuth}>Log in</button>}
        </div>
      </header>
      <div className="sr-only" aria-live="assertive">{m.announce}</div>

      {m.load.state === 'loading' && <p role="status" className="empty">Loading the match…</p>}
      {m.load.state === 'error' && (
        <div className="pad">
          <p role="alert" className="error">{m.load.error}</p>
          <button className="btn" onClick={m.retry}>Try again</button>
        </div>
      )}

      {ready && (
        <>
          <Scoreboard score={m.score} balls={m.balls} compact={tab !== 'live'} />
          <main id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
            {tab === 'live' && <Feed balls={m.balls} lines={m.lines} freshAfter={m.startSeq} />}
            {tab === 'predict' && <Predict session={session} openAuth={openAuth} onLogout={logout} tick={m.lastSeq} />}
            {tab === 'ranks' && <Ranks tick={m.lbTick} me={session?.user.id} />}
            {tab === 'chat' && <Chat chat={m.chat} addChat={m.addChat} session={session} openAuth={openAuth} onLogout={logout} />}
            {tab === 'ask' && <Ask token={session?.token} />}
          </main>
          <nav className="tabs" role="tablist" aria-label="Match sections" onKeyDown={onKeys}>
            {TABS.map(([id, label]) => (
              <button key={id} id={`tab-${id}`} role="tab" aria-selected={tab === id} aria-controls="panel"
                tabIndex={tab === id ? 0 : -1} ref={(el) => { tabRefs.current[id] = el; }} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </nav>
        </>
      )}

      <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)}
        onAuthed={(s) => { save(s); setAuthOpen(false); }} />
    </div>
  );
}
