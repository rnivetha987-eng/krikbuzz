import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';

const LABEL = { '0-5': '0 to 5', '6-10': '6 to 10', '11+': '11+' };

export default function Predict({ session, openAuth, onLogout, tick }) {
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    try { setInfo(await api('/api/matches/demo/predictions/next', { token: session.token })); setErr(''); }
    catch (e) { if (e.status === 401) onLogout(); else setErr(e.message); }
  }, [session, onLogout]);
  useEffect(() => { load(); }, [load, tick]); // the open over changes as balls arrive

  if (!session) return (
    <div className="pad">
      <h2>Predict the next over</h2>
      <p>Pick how many runs the next over will bring. Right bucket scores 10 points, the next bucket scores 3.</p>
      <button className="btn" onClick={openAuth}>Log in to predict</button>
    </div>
  );
  if (err) return <p role="alert" className="error">{err}</p>;
  if (!info) return <p role="status" className="empty">Checking which over is open…</p>;

  async function pick(bucket) {
    setBusy(true); setNote('');
    try {
      await api('/api/matches/demo/predictions', { method: 'POST', token: session.token, body: { ...info.open, bucket } });
      setInfo({ ...info, mine: bucket });
    } catch (e) {
      if (e.status === 401) return onLogout();
      setNote(e.status === 409 ? `${e.message}. Pick again for the new over.` : e.message);
      load();
    } finally { setBusy(false); }
  }

  return (
    <div className="pad">
      <h2>Next over to predict</h2>
      <p>Innings {info.open.innings}, over {info.open.over}. Locks when the over starts. Right bucket scores 10, the next bucket scores 3.</p>
      <div className="buckets" role="group" aria-label="Runs in the over">
        {info.buckets.map((b) => (
          <button key={b} className="bucket" aria-pressed={info.mine === b} disabled={busy || !!info.mine} onClick={() => pick(b)}>
            {LABEL[b]}<small>runs</small>
          </button>
        ))}
      </div>
      <p role="status" className="note">
        {info.mine ? `Your pick: ${LABEL[info.mine]} runs. You will see your points on the Ranks tab.` : note}
      </p>
    </div>
  );
}
