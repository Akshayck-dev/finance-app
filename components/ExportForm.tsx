'use client';
import { useState } from 'react';

// CSV export: pick a month/date range, download transactions (and accounts summary).
// The server route builds the CSV from your own rows (RLS) — nothing leaves Supabase.
export default function ExportForm() {
  const thisMonth = new Date().toISOString().slice(0, 7);
  const [from, setFrom] = useState(`${thisMonth}-01`);
  const [to, setTo] = useState(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toISOString().slice(0, 10));
  const txUrl = `/api/export?type=transactions&from=${from}&to=${to}`;
  const accUrl = `/api/export?type=accounts`;
  return (<div className="space-y-2">
    <p className="text-sm text-slate-500">Transactions CSV includes date, type, category, account, original amount + currency, exchange rate, amount in your main currency, principal/interest for loan payments, and note. Changing exchange rates later never changes old rows — the converted amount is frozen on each transaction.</p>
    <div className="grid grid-cols-2 gap-2">
      <div><label className="text-sm text-slate-500">From</label><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
      <div><label className="text-sm text-slate-500">To</label><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
    </div>
    <a href={txUrl} download className="btn-primary block text-center">Download transactions CSV</a>
    <a href={accUrl} download className="btn-ghost block text-center">Download accounts summary CSV</a>
  </div>);
}
