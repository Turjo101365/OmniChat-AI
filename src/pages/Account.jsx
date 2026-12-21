import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LockKeyhole, LogOut, ShieldCheck, UserRound } from 'lucide-react';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';

function Field({ label, ...props }) {
  return (
    <label className="block">
      <span className="text-[13px] font-medium text-ink">{label}</span>
      <input {...props} className="field mt-1.5 w-full px-3 py-2.5 text-[15px]" />
    </label>
  );
}

export default function Account() {
  const { user, ready, login, register, logout } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState('register');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const signedIn = user && !user.guest;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'register') await register(form.name, form.email, form.password);
      else await login(form.email, form.password);
      navigate('/chat');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-paper text-ink">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[520px] overflow-hidden" aria-hidden="true">
        <div className="grid-field absolute inset-0" />
      </div>
      <Navbar />

      <main className="relative mx-auto max-w-md px-4 pb-24 pt-12 sm:px-6">
        <p className="label !text-accent">Account</p>

        {!ready ? (
          <p className="mt-6 text-mute">Loading…</p>
        ) : signedIn ? (
          <section className="mt-3 animate-rise">
            <h1 className="font-display text-4xl font-semibold tracking-tight">Signed in</h1>
            <div className="mt-8 rounded-2xl border border-rule-strong bg-panel p-5 shadow-card">
              <p className="flex items-center gap-2 text-[15px] font-semibold">
                <UserRound className="h-4 w-4 text-accent" />
                {user.name}
              </p>
              <p className="mt-1 font-mono text-[12px] text-mute">{user.email}</p>
              <p className="mt-4 flex items-start gap-2 text-[13px] leading-6 text-mute">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
                Your conversations and documents are visible only to this account.
              </p>
            </div>
            <div className="mt-6 flex gap-3">
              <Link to="/chat" className="btn-primary">Open chat</Link>
              <button onClick={logout} className="btn-ghost">
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </div>
          </section>
        ) : (
          <section className="mt-3 animate-rise">
            <h1 className="font-display text-4xl font-semibold tracking-tight">
              {mode === 'register' ? 'Keep your work' : 'Welcome back'}
            </h1>
            <p className="mt-3 text-[15px] leading-7 text-mute">
              {mode === 'register'
                ? 'You are using a private guest session. Create an account to keep its chats and documents and open them on another device.'
                : 'Sign in to see your saved chats and documents. What you made as a guest in this browser stays with the guest session.'}
            </p>

            <div role="tablist" className="mt-8 inline-flex rounded-full border border-rule-strong bg-panel p-1 shadow-card">
              {[
                ['register', 'Create account'],
                ['login', 'Sign in'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={mode === id}
                  onClick={() => {
                    setMode(id);
                    setError(null);
                  }}
                  className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${mode === id ? 'bg-ink text-paper' : 'text-mute hover:text-ink'}`}
                >
                  {label}
                </button>
              ))}
            </div>

            <form onSubmit={submit} className="mt-6 space-y-4 rounded-2xl border border-rule-strong bg-panel p-5 shadow-card">
              {mode === 'register' && <Field label="Name" value={form.name} onChange={set('name')} autoComplete="name" maxLength={80} />}
              <Field label="Email" type="email" required value={form.email} onChange={set('email')} autoComplete="email" />
              <Field
                label="Password"
                type="password"
                required
                minLength={mode === 'register' ? 8 : undefined}
                value={form.password}
                onChange={set('password')}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              />
              {mode === 'register' && <p className="text-[12px] text-faint">At least 8 characters.</p>}
              {error && (
                <p role="alert" className="rounded-lg border border-bad/25 bg-bad-soft px-3 py-2 text-[13px] text-bad">
                  {error}
                </p>
              )}
              <button type="submit" disabled={busy} className="btn-primary w-full">
                <LockKeyhole className="h-4 w-4" />
                {busy ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Sign in'}
              </button>
            </form>
          </section>
        )}
      </main>
    </div>
  );
}
