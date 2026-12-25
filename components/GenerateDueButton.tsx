'use client';
import { useState } from 'react';
export default function GenerateDueButton() {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true); setMsg('');
    try {
      const res = await fetch('/api/recurring/generate', { method: 'POST' });
      const j = await res.json();
      setMsg(j.generated > 0 ? `Generated ${j.generated} due recurring transaction${j.generated === 1 ? '' : 's'}.` : 'Nothing due — all recurring transactions are up to date.');
      if (j.generated > 0) setTimeout(() => window.location.reload(), 800);
    } catch { setMsg('Could not generate — check your connection and try again.'); }
    setBusy(false);
  }
  return (<div>
    <button onClick={run} disabled={busy} className="btn-ghost">{busy ? 'Checking…' : 'Generate due now'}</button>
    {msg && <p className="text-sm text-slate-500 mt-2">{msg}</p>}
    <p className="text-xs text-slate-400 mt-1">Recurring transactions are also generated automatically when you open Home — no background server needed.</p>
  </div>);
}
