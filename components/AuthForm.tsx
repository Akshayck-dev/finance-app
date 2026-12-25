'use client';
import { useState } from 'react';
import { createClient } from '../lib/supabase/client';
export default function AuthForm({ mode }: { mode: 'login' | 'signup' | 'reset' }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [msg, setMsg] = useState('');
  async function submit(e: React.FormEvent) { e.preventDefault(); const s = createClient(); if (!s) { setMsg('Supabase is not configured — see /setup.'); return; }
    if (mode === 'reset') { const { error } = await s.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=/reset-password` }); setMsg(error ? error.message : 'Check your email for the reset link.'); return; }
    if (mode === 'signup') { const { error } = await s.auth.signUp({ email, password }); setMsg(error ? error.message : 'Account created — check your email to confirm, then log in.'); if (!error) location.href = '/login'; return; }
    const { error } = await s.auth.signInWithPassword({ email, password }); if (error) setMsg(error.message); else location.href = '/';
  }
  return (<form onSubmit={submit} className="card space-y-3"><h1 className="text-xl font-bold capitalize">{mode === 'reset' ? 'Reset password' : mode === 'login' ? 'Log in' : 'Sign up'}</h1>
    <input type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
    {mode !== 'reset' && <input type="password" required minLength={6} placeholder="Password (6+ characters)" value={password} onChange={(e) => setPassword(e.target.value)} />}
    {msg && <p className="text-sm text-red-600">{msg}</p>}<button className="btn-primary">{mode === 'reset' ? 'Send reset link' : mode === 'login' ? 'Log in' : 'Create account'}</button></form>);
}
