'use client';
import { useState } from 'react';
import { createClient } from '../lib/supabase/client';
import type { Account, Transaction } from '../lib/types';
import { CURRENCY_CODES, fmt } from '../lib/types';
import { deriveBalances } from '../lib/calculations';
import AccountForm from './AccountForm';

// Accounts list with edit + archive. Archived accounts keep their history but
// are hidden from Quick Add and new transactions. Balances stay derived.
export default function AccountManager({ accounts, transactions }: { accounts: Account[]; transactions: Transaction[] }) {
  const [editing, setEditing] = useState<Account | null>(null);
  const [msg, setMsg] = useState('');
  const balances = deriveBalances(accounts, transactions);
  async function archive(a: Account, archived: boolean) {
    const s = createClient(); if (!s) return;
    const { error } = await s.from('accounts').update({ archived }).eq('id', a.id);
    if (error) setMsg(error.message); else location.reload();
  }
  return (<div className="space-y-4">
    <AccountForm accounts={accounts} />
    {msg && <p className="text-red-600 text-sm">{msg}</p>}
    {accounts.length === 0 && <div className="card text-slate-500 text-center py-8">No accounts yet. Add your bank accounts, cards, cash and wallets above. Never enter full card numbers, CVVs, PINs or bank logins — this app never asks for them.</div>}
    {accounts.map((a) => (
      <div key={a.id} className="card">
        <div className="flex justify-between gap-3">
          <div><b>{a.name}</b>{a.archived ? <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700">Archived</span> : null}
            <div className="text-sm text-slate-500">{a.type} · {a.currency}{a.type === 'credit_card' && a.credit_limit ? ` · limit ${fmt(a.credit_limit, a.currency)}` : ''}{a.linked_bank_account_id ? ' · linked debit card' : ''}</div></div>
          <div className="text-right"><b>{a.type === 'credit_card' ? `owes ${fmt(balances.get(a.id) ?? 0, a.currency)}` : fmt(balances.get(a.id) ?? 0, a.currency)}</b>
            {a.type === 'credit_card' && a.credit_limit ? <div className="text-sm text-emerald-600">Available: {fmt(Math.max(0, a.credit_limit - (balances.get(a.id) ?? 0)), a.currency)}</div> : null}
            {a.type === 'credit_card' && a.due_day ? <div className="text-sm text-slate-500">Due day {a.due_day}{a.statement_day ? ` · statement day ${a.statement_day}` : ''}</div> : null}</div>
        </div>
        <div className="flex gap-2 mt-3">
          <button className="btn-ghost !w-auto px-4 py-2" onClick={() => setEditing(editing?.id === a.id ? null : a)}>{editing?.id === a.id ? 'Close edit' : 'Edit'}</button>
          <button className="btn-ghost !w-auto px-4 py-2" onClick={() => archive(a, !a.archived)}>{a.archived ? 'Unarchive' : 'Archive'}</button>
        </div>
        {editing?.id === a.id && <AccountEditForm account={a} accounts={accounts} />}
      </div>
    ))}
  </div>);
}

function AccountEditForm({ account, accounts }: { account: Account; accounts: Account[] }) {
  const [name, setName] = useState(account.name);
  const [currency, setCurrency] = useState(account.currency);
  const [opening, setOpening] = useState(String(account.opening_balance));
  const [limit, setLimit] = useState(account.credit_limit != null ? String(account.credit_limit) : '');
  const [due, setDue] = useState(account.due_day != null ? String(account.due_day) : '');
  const [statement, setStatement] = useState(account.statement_day != null ? String(account.statement_day) : '');
  const [linked, setLinked] = useState(account.linked_bank_account_id || '');
  const [msg, setMsg] = useState('');
  async function save() {
    const s = createClient(); if (!s) return;
    if (!name.trim()) { setMsg('Enter a name.'); return; }
    const { error } = await s.from('accounts').update({
      name: name.trim(), currency, opening_balance: parseFloat(opening) || 0,
      credit_limit: limit ? parseFloat(limit) : null,
      due_day: due ? parseInt(due) : null, statement_day: statement ? parseInt(statement) : null,
      linked_bank_account_id: linked || null,
    }).eq('id', account.id);
    if (error) setMsg(error.message); else location.reload();
  }
  return (<div className="space-y-2 mt-3 border-t pt-3">
    <p className="text-xs text-slate-500">Type cannot be changed after creation. Changing the opening balance changes the derived balance from the start — use it only to fix a wrong opening figure.</p>
    <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" />
    <div className="grid grid-cols-2 gap-2">
      <div><label className="text-sm text-slate-500">Currency</label><select value={currency} onChange={(e) => setCurrency(e.target.value)}>{CURRENCY_CODES.map((c) => (<option key={c} value={c}>{c}</option>))}</select></div>
      <div><label className="text-sm text-slate-500">{account.type === 'credit_card' ? 'Opening amount owed' : 'Opening balance'}</label><input inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} /></div>
    </div>
    {account.type === 'credit_card' && (<div className="grid grid-cols-3 gap-2"><input inputMode="decimal" placeholder="Credit limit" value={limit} onChange={(e) => setLimit(e.target.value)} /><input inputMode="numeric" placeholder="Statement day" value={statement} onChange={(e) => setStatement(e.target.value)} /><input inputMode="numeric" placeholder="Due day" value={due} onChange={(e) => setDue(e.target.value)} /></div>)}
    <select value={linked} onChange={(e) => setLinked(e.target.value)}><option value="">No linked bank account</option>{accounts.filter((a) => a.type === 'bank' && a.id !== account.id).map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}</select>
    {msg && <p className="text-red-600 text-sm">{msg}</p>}
    <button onClick={save} className="btn-primary">Save changes</button>
  </div>);
}
