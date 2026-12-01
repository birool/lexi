'use client';
import { signIn } from 'next-auth/react';
import { useState } from 'react';

export default function Register() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const r = await fetch('/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, email, password }) });
    if (!r.ok) {
      const body = await r.json().catch(() => null) as { error?: string } | null;
      setErr(body?.error || 'Could not create the account');
      setBusy(false);
      return;
    }

    await signIn('credentials', { email, password, redirect: false });
    window.location.href = '/';
  }

  return (
    <div className="wrap narrow">
      <h1>Create your account</h1>
      <p className="sub">Your books, progress and words stay with you on every device.</p>
      <form onSubmit={submit} className="auth">
        <label>Name<input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>Email<input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Password (8+ characters)<input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
      </form>
      <p className="sub">Already registered? <a href="/login">Sign in</a></p>
    </div>
  );
}
