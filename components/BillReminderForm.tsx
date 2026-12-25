'use client';
import { useState } from 'react';
import { createClient } from '../lib/supabase/client';
import type { Account, BillReminder, Category, Loan } from '../lib/types';
import { CURRENCY_CODES, fmt } from '../lib/types';
import { convertToMain } from '../lib/calculations';

type BType = 'expense' | 'cc_repayment' | 'loan_payment';

export default function BillReminderForm({ accounts, categories, loans, mainCurrency = 'INR', initial, onDone }: {
  accounts: Account[]; categories: Category[]; loans: Loan[]; mainCurrency?: string;
  initial?: BillReminder | null; onDone?: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [type, setType] = useState<BType>(initial?.bill_type ?? 'expense');
  const [amount, setAmount] = useState(initial?.amount_original != null ? String(initial.amount_original) : initial?.amount != null ? String(initial.amount) : '');
  const [accountId, setAccountId] = useState(initial?.account_id ?? accounts.filter((a) => !a.archived && a.type !== 'credit_card')[0]?.id ?? '');
  const [toAccountId, setToAccountId] = useState(initial?.to_account_id ?? '');
  const [categoryId, setCategoryId] = useState(initial?.category_id ?? '');
  const [loanId, setLoanId] = useState(initial?.loan_id ?? '');
  const [dueDay, setDueDay] = useState(initial?.due_day ? String(initial.due_day) : '1');
  const [repeat, setRepeat] = useState<'monthly' | 'one_off'>(initial?.repeat_type ?? 'monthly');
  const [oneOffDate, setOneOffDate] = useState(initial?.one_off_date ?? '');
  const [currency, setCurrency] = useState(initial?.currency ?? mainCurrency);
  const [rate, setRate] = useState(initial?.exchange_rate ? String(initial.exchange_rate) : '1');
  const [note, setNote] = useState(initial?.note ?? '');
  const [msg, setMsg] = useState('');
  const active = accounts.filter((a) => !a.archived);
  const amt = parseFloat(amount) || 0;
  const rateNum = parseFloat(rate) || 0;
  const converted = currency === mainCurrency ? amt : convertToMain(amt, rateNum);

  async function save() {
    const s = createClient(); if (!s) return;
    if (!title.trim() || !amt || !accountId) { setMsg('Enter a name, an amount and the account it is paid from.'); return; }
    if (type === 'cc_repayment' && (!toAccountId || toAccountId === accountId)) { setMsg('Pick the card this bill repays.'); return; }
    if (type === 'loan_payment' && !loanId) { setMsg('Pick the loan this EMI belongs to.'); return; }
    if (repeat === 'one_off' && !oneOffDate) { setMsg('Pick the one-off due date.'); return; }
    if (currency !== mainCurrency && (!rateNum || rateNum <= 0)) { setMsg('Enter the exchange rate to ' + mainCurrency + '.'); return; }
    const { data: { user } } = await s.auth.getUser(); if (!user) return;
    const row = {
      user_id: user.id, title: title.trim(), bill_type: type,
      amount: converted, amount_original: amt, currency,
      exchange_rate: currency === mainCurrency ? 1 : rateNum,
      account_id: accountId, to_account_id: type === 'cc_repayment' ? toAccountId : null,
      category_id: type === 'expense' ? (categoryId || null) : null,
      loan_id: type === 'loan_payment' ? loanId : null,
      due_day: repeat === 'monthly' ? parseInt(dueDay, 10) : 1,
      repeat_type: repeat, one_off_date: repeat === 'one_off' ? oneOffDate : null,
      note: note || null, active: true,
    };
    const { error } = initial
      ? await s.from('bill_reminders').update(row).eq('id', initial.id)
      : await s.from('bill_reminders').insert(row);
    if (error) setMsg(error.message); else { onDone?.(); window.location.reload(); }
  }
  return (<div className="card space-y-2">
    <h2 className="font-bold">{initial ? 'Edit bill reminder' : 'New bill reminder'}</h2>
    <p className="text-xs text-slate-500">Your own bills — rent, a subscription, a card bill, anything. Marking one as paid creates the matching transaction, so balances and reports stay correct.</p>
    <input placeholder="Bill name — e.g. Rent" value={title} onChange={(e) => setTitle(e.target.value)} />
    <div className="grid grid-cols-3 gap-2">
      {(['expense', 'cc_repayment', 'loan_payment'] as BType[]).map((t) => (
        <button key={t} type="button" onClick={() => setType(t)} className={`py-2 rounded-xl text-sm font-semibold ${type === t ? 'bg-emerald-600 text-white' : 'border'}`}>{t === 'expense' ? 'Expense' : t === 'cc_repayment' ? 'Card bill' : 'Loan EMI'}</button>
      ))}
    </div>
    <div className="grid grid-cols-2 gap-2">
      <div><label className="text-sm text-slate-500">Amount ({currency})</label><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
      <div><label className="text-sm text-slate-500">Repeats</label><select value={repeat} onChange={(e) => setRepeat(e.target.value as any)}><option value="monthly">Monthly</option><option value="one_off">One-off</option></select></div>
    </div>
    {currency !== mainCurrency && <p className="text-sm text-slate-500">≈ {fmt(converted, mainCurrency)} in your main currency (frozen when paid).</p>}
    {repeat === 'monthly'
      ? (<><label className="text-sm text-slate-500">Due day of month</label><input inputMode="numeric" value={dueDay} onChange={(e) => setDueDay(e.target.value)} /></>)
      : (<><label className="text-sm text-slate-500">Due date</label><input type="date" value={oneOffDate} onChange={(e) => setOneOffDate(e.target.value)} /></>)}
    <label className="text-sm text-slate-500">Pay from (account)</label>
    <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>{active.filter((a) => a.type !== 'credit_card').map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}</select>
    {type === 'cc_repayment' && (<><label className="text-sm text-slate-500">Card to repay</label>
    <select value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}><option value="">Choose…</option>{active.filter((a) => a.type === 'credit_card').map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}</select></>)}
    {type === 'loan_payment' && (<><label className="text-sm text-slate-500">Loan</label>
    <select value={loanId} onChange={(e) => setLoanId(e.target.value)}><option value="">Choose…</option>{loans.filter((l) => l.status === 'active').map((l) => (<option key={l.id} value={l.id}>{l.name}</option>))}</select></>)}
    {type === 'expense' && (<><label className="text-sm text-slate-500">Category</label>
    <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}><option value="">Choose…</option>{categories.filter((c) => c.kind === 'expense' && !c.archived).map((c) => (<option key={c.id} value={c.id}>{c.icon} {c.name}</option>))}</select></>)}
    <div className="grid grid-cols-2 gap-2">
      <div><label className="text-sm text-slate-500">Currency</label><select value={currency} onChange={(e) => { setCurrency(e.target.value); if (e.target.value === mainCurrency) setRate('1'); }}>{CURRENCY_CODES.map((c) => (<option key={c} value={c}>{c}</option>))}</select></div>
      <div><label className="text-sm text-slate-500">Rate → {mainCurrency}</label><input inputMode="decimal" value={rate} disabled={currency === mainCurrency} onChange={(e) => setRate(e.target.value)} /></div>
    </div>
    <input placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
    {msg && <p className="text-red-600 text-sm">{msg}</p>}
    <button onClick={save} className="btn-primary">{initial ? 'Save changes' : 'Save bill reminder'}</button>
    {initial && onDone && <button onClick={onDone} className="btn-ghost">Cancel</button>}
  </div>);
}
