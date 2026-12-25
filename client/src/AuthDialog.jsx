import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';

export default function AuthDialog({ open, onClose, onAuthed }) {
  const ref = useRef(null);
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (open && !d.open) d.showModal(); // native dialog: focus is trapped and Esc closes it
    if (!open && d.open) d.close();
  }, [open]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const body = mode === 'signup' ? f : { email: f.email, password: f.password };
      onAuthed(await api(`/api/auth/${mode}`, { method: 'POST', body }));
      setF({ name: '', email: '', password: '' });
    } catch (e2) { setErr(e2.message); }
    finally { setBusy(false); }
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-labelledby="auth-title">
      <form onSubmit={submit} className="auth">
        <h2 id="auth-title">{mode === 'login' ? 'Log in' : 'Create your account'}</h2>
        {mode === 'signup' && (<><label htmlFor="a-name">Name</label><input id="a-name" required value={f.name} onChange={set('name')} autoComplete="name" /></>)}
        <label htmlFor="a-email">Email</label>
        <input id="a-email" type="email" required value={f.email} onChange={set('email')} autoComplete="email" />
        <label htmlFor="a-pass">Password</label>
        <input id="a-pass" type="password" required minLength={6} value={f.password} onChange={set('password')}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
        <p role="alert" className="error small">{err}</p>
        <div className="auth-actions">
          <button className="btn" disabled={busy}>{mode === 'login' ? 'Log in' : 'Sign up'}</button>
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
        </div>
        <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setErr(''); }}>
          {mode === 'login' ? 'New here? Create an account' : 'Have an account? Log in'}
        </button>
      </form>
    </dialog>
  );
}
