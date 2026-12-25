'use client';
import { useState } from 'react';
import { createClient } from '../lib/supabase/client';
import type { Account, Loan } from '../lib/types';
import type { BillInstance } from '../lib/bills';
import { fmt } from '../lib/types';
import { deriveLoanRemaining } from '../lib/calculations';
import { daysUntil } from '../lib/bills';

// "Mark as paid" for one bill instance. Creates the matching transaction:
// expense for a normal bill, cc_repayment for a card bill, loan_payment
// (principal/interest split) for a loan EMI — and clears that instance.
export default function BillPayForm({ inst, accounts, loans, transactions, mainCurrency = 'INR' }: {
  inst: BillInstance; accounts: Account[]; loans: Loan[]; transactions: any[]; mainCurrency?: string;
}) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(inst.amount));
  const [payFrom, setPayFrom] = useState(inst.accountId ?? accounts.filter((a) => a.type !== 'credit_card' && !a.archived)[0]?.id ?? '');
  const [principal, setPrincipal] = useState(inst.principalAmount != null ? String(inst.principalAmount) : '');
  const [interest, setInterest] = useState(inst.interestAmount != null ? String(inst.interestAmount) : '0');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [msg, setMsg] = useState('');
  const payables = accounts.filter((a) => a.type !== 'credit_card' && !a.archived);
  const loan = loans.find((l) => l.id === inst.loanId);
  const amt = parseFloat(amount) || 0;

  async function recordSnooze(dismissed: boolean, snoozedUntil: string | null) {
    const s = createClient(); if (!s) return;
    const { data: { user } } = await s.auth.getUser(); if (!user) return;
    await s.from('bill_snoozes').upsert(
      { user_id: user.id, source_kind: inst.sourceKind, source_id: inst.sourceId, occurrence_date: inst.dueDate, snoozed_until: snoozedUntil, dismissed },
      { onConflict: 'user_id,source_kind,source_id,occurrence_date' },
    );
  }
  async function snooze(days: number) {
    const until = new Date(); until.setDate(until.getDate() + days);
    await recordSnooze(false, until.toISOString().slice(0, 10));
    window.location.reload();
  }
  async function dismiss() {
    if (!confirm('Dismiss this occurrence? The bill itself stays — only this due date is hidden.')) return;
    await recordSnooze(true, null);
    window.location.reload();
  }
  async function pay() {
    const s = createClient(); if (!s) return;
    if (!amt || amt <= 0 || !payFrom) { setMsg('Enter an amount and pick the account to pay from.'); return; }
    const { data: { user } } = await s.auth.getUser(); if (!user) return;
    const currency = inst.currency;
    const amountMain = amt;
    if (inst.type === 'loan_payment' && loan) {
      const p = parseFloat(principal) || 0; const i = parseFloat(interest) || 0;
      if (p + i <= 0) { setMsg('Enter principal / interest.'); return; }
      const { error } = await s.from('transactions').insert({
        user_id: user.id, type: 'loan_payment', amount_original: p + i, currency, exchange_rate: 1,
        amount_main: p + i, date, account_id: payFrom, loan_id: loan.id,
        principal_amount: p, interest_amount: i, note: `EMI — ${inst.title}`,
        bill_reminder_id: inst.billReminderId,
      });
      if (error) { setMsg(error.message); return; }
      const remaining = deriveLoanRemaining(loan, transactions as any) - p;
      await s.from('loans').update({ remaining_balance: Math.max(0, remaining), status: remaining <= 0 ? 'paid_off' : 'active' }).eq('id', loan.id);
    } else if (inst.type === 'cc_repayment') {
      const { error } = await s.from('transactions').insert({
        user_id: user.id, type: 'cc_repayment', amount_original: amt, currency, exchange_rate: 1,
        amount_main: amountMain, date, account_id: payFrom, to_account_id: inst.toAccountId,
        note: `Card bill — ${inst.title}`, bill_reminder_id: inst.billReminderId,
      });
      if (error) { setMsg(error.message); return; }
    } else {
      const { error } = await s.from('transactions').insert({
        user_id: user.id, type: 'expense', amount_original: amt, currency, exchange_rate: 1,
        amount_main: amountMain, date, account_id: payFrom, category_id: inst.categoryId,
        note: `Bill — ${inst.title}`, bill_reminder_id: inst.billReminderId,
      });
      if (error) { setMsg(error.message); return; }
    }
    // One-off custom bills are done once paid; monthly ones clear this instance
    // because the matching transaction now exists in this month.
    if (inst.billReminderId) {
      const { data: br } = await s.from('bill_reminders').select('repeat_type').eq('id', inst.billReminderId).single();
      if ((br as any)?.repeat_type === 'one_off') await s.from('bill_reminders').update({ active: false, last_paid_date: date }).eq('id', inst.billReminderId);
      else await s.from('bill_reminders').update({ last_paid_date: date }).eq('id', inst.billReminderId);
    }
    window.location.reload();
  }
  const d = daysUntil(inst.dueDate, new Date().toISOString().slice(0, 10));
  const dueLabel = d < 0 ? `${Math.abs(d)} day${Math.abs(d) === 1 ? '' : 's'} overdue` : d === 0 ? 'Due today' : `Due in ${d} day${d === 1 ? '' : 's'}`;
  const badge = inst.status === 'overdue' ? 'bg-red-100 text-red-700' : inst.status === 'due_soon' ? 'bg-amber-100 text-amber-800' : inst.status === 'snoozed' ? 'bg-slate-200 text-slate-600' : 'bg-emerald-100 text-emerald-700';
  return (<div className="card">
    <div className="flex justify-between gap-2"><div><b>{inst.title}</b><div className="text-sm text-slate-500">{inst.type === 'loan_payment' ? 'Loan EMI' : inst.type === 'cc_repayment' ? 'Card bill' : 'Bill'} · due {inst.dueDate}</div></div>
    <div className="text-right"><b>{fmt(inst.amount, inst.currency)}</b><div><span className={`text-xs px-2 py-0.5 rounded-full ${badge}`}>{inst.status === 'snoozed' ? `Snoozed to ${inst.snoozedUntil}` : dueLabel}</span></div></div></div>
    {!open ? (<div className="flex gap-2 mt-3">
      <button onClick={() => setOpen(true)} className="btn-primary !w-auto px-4 py-2 text-sm">Mark as paid</button>
      <button onClick={() => snooze(7)} className="btn-ghost !w-auto px-3 py-2 text-sm">Snooze 7 days</button>
      <button onClick={dismiss} className="btn-ghost !w-auto px-3 py-2 text-sm">Dismiss</button>
    </div>) : (<div className="space-y-2 mt-3">
      {inst.type === 'loan_payment' && (<div className="grid grid-cols-2 gap-2">
        <div><label className="text-sm text-slate-500">Principal ({inst.currency})</label><input inputMode="decimal" value={principal} onChange={(e) => setPrincipal(e.target.value)} /></div>
        <div><label className="text-sm text-slate-500">Interest ({inst.currency})</label><input inputMode="decimal" value={interest} onChange={(e) => setInterest(e.target.value)} /></div>
      </div>)}
      <div className="grid grid-cols-2 gap-2">
        {inst.type !== 'loan_payment' && (<div><label className="text-sm text-slate-500">Amount ({inst.currency})</label><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>)}
        {inst.type === 'loan_payment' && (<div><label className="text-sm text-slate-500">Total EMI ({inst.currency})</label><input value={fmt((parseFloat(principal) || 0) + (parseFloat(interest) || 0), inst.currency)} disabled /></div>)}
        <div><label className="text-sm text-slate-500">Date paid</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
      </div>
      <label className="text-sm text-slate-500">Pay from</label>
      <select value={payFrom} onChange={(e) => setPayFrom(e.target.value)}>{payables.map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}</select>
      {inst.type === 'cc_repayment' && <p className="text-xs text-slate-500">This records a card repayment — it is not an expense, and it lowers the amount owed on the card.</p>}
      {inst.type === 'loan_payment' && <p className="text-xs text-slate-500">Principal reduces the loan; interest does not. The payment shows on its own EMI line in Reports.</p>}
      {msg && <p className="text-red-600 text-sm">{msg}</p>}
      <button onClick={pay} className="btn-primary">Record payment</button>
      <button onClick={() => setOpen(false)} className="btn-ghost">Cancel</button>
    </div>)}
  </div>);
}
