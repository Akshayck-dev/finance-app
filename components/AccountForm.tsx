'use client';
import { useState } from 'react';
import { createClient } from '../lib/supabase/client';
import type { Account } from '../lib/types';
import { CURRENCY_CODES } from '../lib/types';
export default function AccountForm({ accounts }: { accounts: Account[] }) {
  const [name, setName] = useState(''); const [type, setType] = useState('bank'); const [currency, setCurrency] = useState('INR'); const [opening, setOpening] = useState('0'); const [limit, setLimit] = useState(''); const [due, setDue] = useState(''); const [statement, setStatement] = useState(''); const [linked, setLinked] = useState(''); const [msg, setMsg] = useState('');
  async function save() { const s = createClient(); if (!s) return; const { data: { user } } = await s.auth.getUser(); if (!user || !name) { setMsg('Enter a name.'); return; }
    const { error } = await s.from('accounts').insert({ user_id: user.id, type, name, currency, opening_balance: parseFloat(opening) || 0, credit_limit: limit ? parseFloat(limit) : null, due_day: due ? parseInt(due) : null, statement_day: statement ? parseInt(statement) : null, linked_bank_account_id: linked || null });
    if (error) setMsg(error.message); else location.reload(); }
  return (<div className="card space-y-2"><h2 className="font-bold">Add account / card</h2>
    <input placeholder="Name — e.g. Bank 1, Card A" value={name} onChange={(e) => setName(e.target.value)} />
    <select value={type} onChange={(e) => setType(e.target.value)}><option value="bank">Bank account</option><option value="cash">Cash</option><option value="wallet">Digital wallet</option><option value="credit_card">Credit card</option></select>
    <div className="grid grid-cols-2 gap-2">
      <div><label className="text-sm text-slate-500">Currency</label><select value={currency} onChange={(e) => setCurrency(e.target.value)}>{CURRENCY_CODES.map((c) => (<option key={c} value={c}>{c}</option>))}</select></div>
      <div><label className="text-sm text-slate-500">{type === 'credit_card' ? 'Opening amount owed' : 'Opening balance'}</label><input inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} /></div>
    </div>
    {type === 'credit_card' && (<div className="grid grid-cols-3 gap-2"><input inputMode="decimal" placeholder="Credit limit" value={limit} onChange={(e) => setLimit(e.target.value)} /><input inputMode="numeric" placeholder="Statement day" value={statement} onChange={(e) => setStatement(e.target.value)} /><input inputMode="numeric" placeholder="Due day (1–31)" value={due} onChange={(e) => setDue(e.target.value)} /></div>)}
    <select value={linked} onChange={(e) => setLinked(e.target.value)}><option value="">Debit card? Link to a bank account…</option>{accounts.filter((a) => a.type === 'bank').map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}</select>
    <p className="text-xs text-slate-500">A debit card shares its bank account's balance. Never enter a full card number, CVV, PIN or bank login.</p>
    {msg && <p className="text-red-600 text-sm">{msg}</p>}<button onClick={save} className="btn-primary">Add account</button></div>);
}
