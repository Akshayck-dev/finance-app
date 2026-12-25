'use client';
import { useState } from 'react';
import { createClient } from '../lib/supabase/client';
import type { Account, Category, Loan, Transaction } from '../lib/types';
import { CURRENCY_CODES, fmt } from '../lib/types';
import { convertToMain } from '../lib/calculations';

// Editing a transaction replaces it (amount / rate / date / principal-interest)
// and every balance, loan balance and report recalculates from transactions.
export default function EditTxForm({ tx, accounts, categories, loans = [], mainCurrency = 'INR' }: { tx: Transaction; accounts: Account[]; categories: Category[]; loans?: Loan[]; mainCurrency?: string }) {
  const [amount, setAmount] = useState(String(tx.amount_original));
  const [currency, setCurrency] = useState(tx.currency);
  const [rate, setRate] = useState(String(tx.exchange_rate));
  const [date, setDate] = useState(tx.date);
  const [note, setNote] = useState(tx.note || '');
  const [categoryId, setCategoryId] = useState(tx.category_id || '');
  const [principal, setPrincipal] = useState(tx.principal_amount != null ? String(tx.principal_amount) : '');
  const [interest, setInterest] = useState(tx.interest_amount != null ? String(tx.interest_amount) : '');
  const [msg, setMsg] = useState('');
  const isLoanPayment = tx.type === 'loan_payment';
  const amt = parseFloat(amount) || 0;
  const rateNum = parseFloat(rate) || 0;
  const converted = currency === mainCurrency ? amt : convertToMain(amt, rateNum);
  async function save() {
    const s = createClient(); if (!s) return;
    if (!amt) { setMsg('Enter an amount.'); return; }
    if (currency !== mainCurrency && (!rateNum || rateNum <= 0)) { setMsg('Enter the exchange rate to ' + mainCurrency + '.'); return; }
    const patch: Record<string, unknown> = {
      amount_original: amt, currency, exchange_rate: currency === mainCurrency ? 1 : rateNum,
      amount_main: converted, date, note: note || null, category_id: categoryId || null,
    };
    if (isLoanPayment) {
      const p = parseFloat(principal); const i = parseFloat(interest);
      // Principal/interest are in main currency (they split the EMI total).
      patch.principal_amount = Number.isFinite(p) ? p : converted;
      patch.interest_amount = Number.isFinite(i) ? i : 0;
      patch.amount_original = amt;
      patch.amount_main = converted;
    }
    const { error } = await s.from('transactions').update(patch).eq('id', tx.id);
    if (error) { setMsg(error.message); return; }
    if (isLoanPayment && tx.loan_id) {
      // Keep the loan's stored remaining balance in step with the edited payment.
      const { data: pays } = await s.from('transactions').select('principal_amount,amount_main').eq('loan_id', tx.loan_id).eq('type', 'loan_payment');
      const { data: loanRows } = await s.from('loans').select('original_amount').eq('id', tx.loan_id).single();
      if (loanRows) {
        const principalPaid = (pays ?? []).reduce((sum: number, p: any) => sum + Number(p.principal_amount ?? p.amount_main), 0);
        const remaining = Math.max(0, Number(loanRows.original_amount) - principalPaid);
        await s.from('loans').update({ remaining_balance: remaining, status: remaining <= 0 ? 'paid_off' : 'active' }).eq('id', tx.loan_id);
      }
    }
    location.href = '/transactions';
  }
  const loan = loans.find((l) => l.id === tx.loan_id);
  return (<div className="card space-y-2">
    <p>Type: <b>{tx.type.replace('_', ' ')}</b> · Account: <b>{accounts.find((a) => a.id === tx.account_id)?.name}</b>{tx.to_account_id ? <> → <b>{accounts.find((a) => a.id === tx.to_account_id)?.name}</b></> : null}{loan ? <> · Loan: <b>{loan.name}</b></> : null}</p>
    <label className="text-sm text-slate-500">Amount (original currency)</label>
    <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
    <div className="grid grid-cols-2 gap-2">
      <div><label className="text-sm text-slate-500">Currency</label><select value={currency} onChange={(e) => { setCurrency(e.target.value); if (e.target.value === mainCurrency) setRate('1'); }}>{CURRENCY_CODES.map((c) => (<option key={c} value={c}>{c}</option>))}</select></div>
      <div><label className="text-sm text-slate-500">Rate → {mainCurrency} (editable)</label><input inputMode="decimal" value={rate} disabled={currency === mainCurrency} onChange={(e) => setRate(e.target.value)} /></div>
    </div>
    {currency !== mainCurrency && <p className="text-sm text-slate-500">Converted: <b>{fmt(converted, mainCurrency)}</b> — frozen on this transaction.</p>}
    {isLoanPayment && (<div className="grid grid-cols-2 gap-2">
      <div><label className="text-sm text-slate-500">Principal ({mainCurrency})</label><input inputMode="decimal" value={principal} onChange={(e) => setPrincipal(e.target.value)} /></div>
      <div><label className="text-sm text-slate-500">Interest ({mainCurrency})</label><input inputMode="decimal" value={interest} onChange={(e) => setInterest(e.target.value)} /></div>
    </div>)}
    <label className="text-sm text-slate-500">Date</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
    <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}><option value="">No category</option>{categories.map((c) => (<option key={c.id} value={c.id}>{c.icon} {c.name}</option>))}</select>
    <input placeholder="Note" value={note} onChange={(e) => setNote(e.target.value)} />
    {msg && <p className="text-red-600 text-sm">{msg}</p>}
    <button onClick={save} className="btn-primary">Save changes</button>
  </div>);
}
