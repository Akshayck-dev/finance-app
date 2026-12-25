'use client';
import { useState } from 'react';
import { createClient } from '../lib/supabase/client';
import type { Account, Category, Loan, RecurringTx } from '../lib/types';
import { CURRENCY_CODES } from '../lib/types';
import { convertToMain } from '../lib/calculations';
import { advanceDate } from '../lib/recurring';

type RType = 'income' | 'expense' | 'transfer' | 'cc_repayment' | 'loan_payment';

export default function RecurringForm({ accounts, categories, loans, mainCurrency = 'INR' }: { accounts: Account[]; categories: Category[]; loans: Loan[]; mainCurrency?: string }) {
  const [type, setType] = useState<RType>('expense');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState(accounts.filter((a) => !a.archived)[0]?.id || '');
  const [toAccountId, setToAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [loanId, setLoanId] = useState('');
  const [frequency, setFrequency] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState('');
  const [currency, setCurrency] = useState(mainCurrency);
  const [rate, setRate] = useState('1');
  const [principal, setPrincipal] = useState('');
  const [interest, setInterest] = useState('0');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const active = accounts.filter((a) => !a.archived);
  const amt = parseFloat(amount) || 0;
  const rateNum = parseFloat(rate) || 0;
  const converted = currency === mainCurrency ? amt : convertToMain(amt, rateNum);

  async function save() {
    const s = createClient(); if (!s) return;
    if (!amt || !accountId || !startDate) { setMsg('Enter an amount, pick an account and a start date.'); return; }
    if ((type === 'transfer' || type === 'cc_repayment') && (!toAccountId || toAccountId === accountId)) { setMsg('Pick a different destination account.'); return; }
    if (type === 'loan_payment' && !loanId) { setMsg('Pick the loan this EMI belongs to.'); return; }
    if (currency !== mainCurrency && (!rateNum || rateNum <= 0)) { setMsg('Enter the exchange rate to ' + mainCurrency + '.'); return; }
    const { data: { user } } = await s.auth.getUser(); if (!user) return;
    const p = parseFloat(principal) || 0; const i = parseFloat(interest) || 0;
    const { error } = await s.from('recurring_transactions').insert({
      user_id: user.id, type, amount_original: amt, currency,
      exchange_rate: currency === mainCurrency ? 1 : rateNum,
      account_id: accountId, to_account_id: (type === 'transfer' || type === 'cc_repayment') ? toAccountId : null,
      category_id: (type === 'expense' || type === 'income') ? (categoryId || null) : null,
      loan_id: type === 'loan_payment' ? loanId : null,
      principal_amount: type === 'loan_payment' ? (principal ? p : null) : null,
      interest_amount: type === 'loan_payment' ? i : null,
      note: note || null, frequency, next_date: startDate, start_date: startDate,
      end_date: endDate || null, active: true,
    });
    if (error) setMsg(error.message); else window.location.reload();
  }
  const btn = (t: RType, label: string, cls: string) => (
    <button key={t} type="button" onClick={() => setType(t)} className={`py-2 rounded-xl text-sm font-semibold ${type === t ? cls + ' text-white' : 'border'}`}>{label}</button>
  );
  return (<div className="card space-y-2">
    <h2 className="font-bold">New recurring transaction</h2>
    <div className="grid grid-cols-3 gap-2">
      {btn('expense', 'Expense', 'bg-red-600')}{btn('income', 'Income', 'bg-emerald-600')}{btn('transfer', 'Transfer', 'bg-blue-600')}
      {btn('cc_repayment', 'Repay card', 'bg-violet-600')}{btn('loan_payment', 'Loan EMI', 'bg-amber-600')}
    </div>
    <p className="text-xs text-slate-500">Due instances are created automatically when you open Home — one per due date, never duplicated. Skipping one never creates it later.</p>
    <div className="grid grid-cols-2 gap-2">
      <div><label className="text-sm text-slate-500">Amount ({currency})</label><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="500" /></div>
      <div><label className="text-sm text-slate-500">Frequency</label><select value={frequency} onChange={(e) => setFrequency(e.target.value as any)}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></div>
    </div>
    {currency !== mainCurrency && <p className="text-sm text-slate-500">≈ {converted.toLocaleString('en-IN')} {mainCurrency} per instance (frozen at entry).</p>}
    <div className="grid grid-cols-2 gap-2">
      <div><label className="text-sm text-slate-500">Start date</label><input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></div>
      <div><label className="text-sm text-slate-500">End date (optional)</label><input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} /></div>
    </div>
    <label className="text-sm text-slate-500">From account</label>
    <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>{active.map((a) => (<option key={a.id} value={a.id}>{a.name} ({a.type})</option>))}</select>
    {(type === 'transfer' || type === 'cc_repayment') && (<><label className="text-sm text-slate-500">{type === 'transfer' ? 'To account' : 'To card'}</label>
    <select value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}><option value="">Choose…</option>{active.filter((a) => a.id !== accountId && (type === 'transfer' ? true : a.type === 'credit_card')).map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}</select></>)}
    {type === 'loan_payment' && (<><label className="text-sm text-slate-500">Loan</label>
    <select value={loanId} onChange={(e) => setLoanId(e.target.value)}><option value="">Choose…</option>{loans.filter((l) => l.status === 'active').map((l) => (<option key={l.id} value={l.id}>{l.name}</option>))}</select>
    <div className="grid grid-cols-2 gap-2"><div><label className="text-sm text-slate-500">Principal (optional)</label><input inputMode="decimal" value={principal} onChange={(e) => setPrincipal(e.target.value)} placeholder="all principal" /></div>
    <div><label className="text-sm text-slate-500">Interest</label><input inputMode="decimal" value={interest} onChange={(e) => setInterest(e.target.value)} /></div></div></>)}
    {(type === 'expense' || type === 'income') && (<><label className="text-sm text-slate-500">Category</label>
    <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}><option value="">Choose…</option>{categories.filter((c) => c.kind === type && !c.archived).map((c) => (<option key={c.id} value={c.id}>{c.icon} {c.name}</option>))}</select></>)}
    <div className="grid grid-cols-2 gap-2">
      <div><label className="text-sm text-slate-500">Currency</label><select value={currency} onChange={(e) => { setCurrency(e.target.value); if (e.target.value === mainCurrency) setRate('1'); }}>{CURRENCY_CODES.map((c) => (<option key={c} value={c}>{c}</option>))}</select></div>
      <div><label className="text-sm text-slate-500">Rate → {mainCurrency}</label><input inputMode="decimal" value={rate} disabled={currency === mainCurrency} onChange={(e) => setRate(e.target.value)} /></div>
    </div>
    <input placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
    {msg && <p className="text-red-600 text-sm">{msg}</p>}
    <button onClick={save} className="btn-primary">Save recurring</button>
  </div>);
}

export function RecurringRow({ rec, accounts, categories, loans }: { rec: RecurringTx; accounts: Account[]; categories: Category[]; loans: Loan[] }) {
  const [msg, setMsg] = useState('');
  const acc = accounts.find((a) => a.id === rec.account_id);
  const cat = categories.find((c) => c.id === rec.category_id);
  const loan = loans.find((l) => l.id === rec.loan_id);
  async function update(patch: any) {
    const s = createClient(); if (!s) return;
    const { error } = await s.from('recurring_transactions').update(patch).eq('id', rec.id);
    if (error) setMsg(error.message); else window.location.reload();
  }
  async function remove() {
    if (!confirm('Delete this recurring rule? Transactions already generated from it stay in your history.')) return;
    const s = createClient(); if (!s) return;
    const { error } = await s.from('recurring_transactions').delete().eq('id', rec.id);
    if (error) setMsg(error.message); else window.location.reload();
  }
  async function skipNext() {
    // Skipping adds the next due date to skipped_dates and moves next_date past it.
    const skipped = [...(rec.skipped_dates ?? []), rec.next_date];
    const next = advanceDate(rec.next_date, rec.frequency, new Date(rec.start_date ?? rec.next_date).getDate());
    await update({ skipped_dates: skipped, next_date: next });
  }
  return (<div className="card space-y-1">
    <div className="flex justify-between gap-2"><div><b>{rec.note || rec.type}</b>{!rec.active && <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700">Paused</span>}<div className="text-sm text-slate-500">{rec.type.replace('_', ' ')} · {rec.frequency} · {acc?.name}{cat ? ` · ${cat.icon} ${cat.name}` : ''}{loan ? ` · ${loan.name}` : ''}</div></div>
    <b>{Number(rec.amount_original).toLocaleString('en-IN')} {rec.currency}</b></div>
    <div className="text-sm text-slate-500">Next due: <b>{rec.next_date}</b>{rec.end_date ? ` · ends ${rec.end_date}` : ''}{rec.last_generated_date ? ` · last generated ${rec.last_generated_date}` : ' · nothing generated yet'}</div>
    {msg && <p className="text-red-600 text-sm">{msg}</p>}
    <div className="flex gap-2 pt-1">
      <button onClick={() => update({ active: !rec.active })} className="btn-ghost !w-auto px-3 py-2 text-sm">{rec.active ? 'Pause' : 'Resume'}</button>
      <button onClick={skipNext} className="btn-ghost !w-auto px-3 py-2 text-sm">Skip next</button>
      <button onClick={remove} className="btn-ghost !w-auto px-3 py-2 text-sm text-red-600">Delete</button>
    </div>
  </div>);
}
