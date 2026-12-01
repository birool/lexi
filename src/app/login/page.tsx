'use client';
import { signIn } from 'next-auth/react';
import { useState } from 'react';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const r = await signIn('credentials', { email, password, redirect: false });
    if (r?.error) { setErr('Wrong email or password'); setBusy(false); } else window.location.href = '/';
  }

  return (
    <div className="wrap narrow">
      <h1>Welcome back</h1>
      <p className="sub">Sign in to continue reading.</p>
      <form onSubmit={submit} className="auth">
        <label>Email<input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="sub">New here? <a href="/register">Create an account</a></p>
    </div>
  );
}
