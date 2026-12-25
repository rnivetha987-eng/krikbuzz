import { useState } from 'react';
import { api } from './api.js';

const IDEAS = ['Who is the top scorer?', 'How many sixes so far?', 'What is the run rate?', 'Who has taken the most wickets?'];

export default function Ask({ token }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function go(question) {
    const text = question.trim();
    if (!text || busy) return;
    setQ(text); setBusy(true); setErr(''); setRes(null);
    try { setRes(await api('/api/matches/demo/ask', { method: 'POST', token, body: { question: text } })); }
    catch (e) { setErr(e.status === 429 ? 'Too many questions. Wait a moment and ask again.' : e.message); }
    finally { setBusy(false); }
  }

  return (
    <div className="pad">
      <h2>Ask the match</h2>
      <p>Answers come only from this match&apos;s ball-by-ball record.</p>
      <form className="ask-form" onSubmit={(e) => { e.preventDefault(); go(q); }}>
        <label className="sr-only" htmlFor="ask-q">Your question</label>
        <input id="ask-q" value={q} onChange={(e) => setQ(e.target.value)} maxLength={300} placeholder="Ask about the score, batters or bowlers" />
        <button className="btn" disabled={busy || !q.trim()}>Ask</button>
      </form>
      <ul className="ideas">
        {IDEAS.map((i) => <li key={i}><button className="idea" onClick={() => go(i)}>{i}</button></li>)}
      </ul>
      <div aria-live="polite">
        {busy && <p className="note">Checking the scorecard…</p>}
        {err && <p role="alert" className="error">{err}</p>}
        {res && <p className={res.answerable ? 'answer' : 'answer refusal'}>{res.answer}</p>}
      </div>
    </div>
  );
}
