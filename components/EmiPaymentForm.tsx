'use client';
import { useState } from 'react';
import { createClient } from '../lib/supabase/client';
import type { Account, Loan, Transaction } from '../lib/types';
import { CURRENCY_CODES, fmt } from '../lib/types';
import { convertToMain, deriveLoanRemaining } from '../lib/calculations';

// "Mark EMI as paid" — creates the matching loan_payment transaction.
// Principal reduces what is owed; interest does not. Total EMI = principal + interest.
export default function EmiPaymentForm({ loan, accounts, transactions, mainCurrency = 'INR' }: { loan: Loan; accounts: Account[]; transactions: Transaction[]; mainCurrency?: string }) {
  const [principal, setPrincipal] = useState(loan.monthly_emi != null ? String(loan.monthly_emi) : '');
  const [interest, setInterest] = useState('0');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [payAccount, setPayAccount] = useState(loan.payment_account_id || accounts.filter((a) => a.type !== 'credit_card' && !a.archived)[0]?.id || '');
  const [currency, setCurrency] = useState(accounts.find((a) => a.id === (loan.payment_account_id || ''))?.currency || mainCurrency);
  const [rate, setRate] = useState('1');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');

  const p = parseFloat(principal) || 0;
  const i = parseFloat(interest) || 0;
  const total = p + i;
  const rateNum = parseFloat(rate) || 0;
  const totalMain = currency === mainCurrency ? total : convertToMain(total, rateNum);
  const remaining = deriveLoanRemaining(loan, transactions);

  async function save() {
    const s = createClient(); if (!s) return;
    if (total <= 0 || !payAccount) { setMsg('Enter a principal / interest amount and pick the payment account.'); return; }
    if (currency !== mainCurrency && (!rateNum || rateNum <= 0)) { setMsg('Enter the exchange rate to ' + mainCurrency + '.'); return; }
    if (p < 0 || i < 0) { setMsg('Amounts cannot be negative.'); return; }
    const { data: { user } } = await s.auth.getUser(); if (!user) return;
    // Principal and interest are stored in main currency (they split the EMI);
    // the original amount is in the payment currency, converted at the rate shown.
    const principalMain = currency === mainCurrency ? p : convertToMain(p, rateNum);
    const interestMain = currency === mainCurrency ? i : convertToMain(i, rateNum);
    const { error } = await s.from('transactions').insert({
      user_id: user.id, type: 'loan_payment', amount_original: total, currency,
      exchange_rate: currency === mainCurrency ? 1 : rateNum, amount_main: totalMain,
      date, account_id: payAccount, loan_id: loan.id,
      principal_amount: principalMain, interest_amount: interestMain,
      note: note || `EMI — ${loan.name}`,
    });
    if (error) { setMsg(error.message); return; }
    const newRemaining = Math.max(0, remaining - principalMain);
    await s.from('loans').update({ remaining_balance: newRemaining, status: newRemaining <= 0 ? 'paid_off' : 'active' }).eq('id', loan.id);
    location.reload();
  }
  function onAccount(id: string) {
    setPayAccount(id);
    const a = accounts.find((x) => x.id === id);
    if (a) { setCurrency(a.currency || mainCurrency); setRate(a.currency === mainCurrency ? '1' : rate); }
  }
  return (<div className="card space-y-2">
    <h2 className="font-bold">Mark EMI as paid</h2>
    <p className="text-sm text-slate-500">Remaining: <b>{fmt(remaining, mainCurrency)}</b> · EMI: <b>{loan.monthly_emi ? fmt(loan.monthly_emi, mainCurrency) : '—'}</b></p>
    <div className="grid grid-cols-2 gap-2">
      <div><label className="text-sm text-slate-500">Principal ({currency})</label><input inputMode="decimal" value={principal} onChange={(e) => setPrincipal(e.target.value)} /></div>
      <div><label className="text-sm text-slate-500">Interest ({currency})</label><input inputMode="decimal" value={interest} onChange={(e) => setInterest(e.target.value)} /></div>
    </div>
    <p className="text-sm">Total EMI: <b>{fmt(total, currency)}</b>{currency !== mainCurrency ? <> ≈ <b>{fmt(totalMain, mainCurrency)}</b></> : null} · principal reduces the loan; interest does not.</p>
    <label className="text-sm text-slate-500">Date</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
    <label className="text-sm text-slate-500">Pay from</label>
    <select value={payAccount} onChange={(e) => onAccount(e.target.value)}>{accounts.filter((a) => a.type !== 'credit_card' && !a.archived).map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}</select>
    <div className="grid grid-cols-2 gap-2">
      <div><label className="text-sm text-slate-500">Currency</label><select value={currency} onChange={(e) => { setCurrency(e.target.value); if (e.target.value === mainCurrency) setRate('1'); }}>{CURRENCY_CODES.map((c) => (<option key={c} value={c}>{c}</option>))}</select></div>
      <div><label className="text-sm text-slate-500">Rate → {mainCurrency} (editable)</label><input inputMode="decimal" value={rate} disabled={currency === mainCurrency} onChange={(e) => setRate(e.target.value)} /></div>
    </div>
    <input placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
    {msg && <p className="text-red-600 text-sm">{msg}</p>}
    <button onClick={save} className="btn-primary">Record EMI payment</button>
  </div>);
}
