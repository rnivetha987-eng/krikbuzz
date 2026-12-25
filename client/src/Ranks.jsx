import { useEffect, useState } from 'react';
import { api } from './api.js';

export default function Ranks({ tick, me }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let off = false;
    api('/api/matches/demo/leaderboard')
      .then((d) => { if (!off) { setRows(d.leaderboard); setErr(''); } })
      .catch((e) => { if (!off) setErr(e.message); });
    return () => { off = true; };
  }, [tick]); // refetch whenever the server pushes a leaderboard update

  if (err) return <p role="alert" className="error">{err}</p>;
  if (!rows) return <p role="status" className="empty">Loading the leaderboard…</p>;
  if (!rows.length) return <p className="empty">No scores yet. Predictions are scored when an over ends.</p>;
  return (
    <>
      <h2>Leaderboard</h2>
      <table className="ranks">
        <caption className="sr-only">Prediction leaderboard</caption>
        <thead><tr><th scope="col">Rank</th><th scope="col">Fan</th><th scope="col">Points</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.userId} className={me === r.userId ? 'me' : undefined}>
              <td>{r.rank}</td><td>{r.name}{me === r.userId && ' (you)'}</td><td>{r.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
