'use client';
import { useState } from 'react';
import { createClient } from '../lib/supabase/client';
import type { Account, Loan } from '../lib/types';
import { fmt } from '../lib/types';

// Add or edit a loan. "Money received" creates a loan_received transaction that
// credits the chosen account — receiving a loan is NOT income, and it does not
// increase the amount owed (the original amount is what is owed).
export default function LoanForm({ accounts, loan }: { accounts: Account[]; loan?: Loan | null }) {
  const isEdit = Boolean(loan);
  const [name, setName] = useState(loan?.name || '');
  const [lender, setLender] = useState(loan?.lender || '');
  const [original, setOriginal] = useState(loan ? String(loan.original_amount) : '');
  const [rate, setRate] = useState(loan?.interest_rate != null ? String(loan.interest_rate) : '');
  const [emi, setEmi] = useState(loan?.monthly_emi != null ? String(loan.monthly_emi) : '');
  const [dueDay, setDueDay] = useState(loan?.due_day != null ? String(loan.due_day) : '');
  const [start, setStart] = useState(loan?.start_date || new Date().toISOString().slice(0, 10));
  const [end, setEnd] = useState(loan?.end_date || '');
  const [payAccount, setPayAccount] = useState(loan?.payment_account_id || '');
  const [received, setReceived] = useState(false);
  const [receivedAccount, setReceivedAccount] = useState('');
  const [msg, setMsg] = useState('');

  async function save() {
    const s = createClient(); if (!s) return;
    const orig = parseFloat(original);
    if (!name.trim() || !orig || orig <= 0) { setMsg('Enter a loan name and an original amount.'); return; }
    const { data: { user } } = await s.auth.getUser(); if (!user) return;
    const row = {
      user_id: user.id, name: name.trim(), lender: lender.trim() || null,
      original_amount: orig, remaining_balance: orig,
      interest_rate: rate ? parseFloat(rate) : null, monthly_emi: emi ? parseFloat(emi) : null,
      due_day: dueDay ? parseInt(dueDay) : null, start_date: start || null, end_date: end || null,
      payment_account_id: payAccount || null,
    };
    if (isEdit && loan) {
      // Keep the stored remaining_balance in step with the new original amount:
      // remaining = original − principal already paid (recomputed from transactions).
      const { data: pays } = await s.from('transactions').select('principal_amount,amount_main').eq('loan_id', loan.id).eq('type', 'loan_payment');
      const principalPaid = (pays ?? []).reduce((sum: number, p: any) => sum + Number(p.principal_amount ?? p.amount_main), 0);
      const { error } = await s.from('loans').update({ ...row, remaining_balance: Math.max(0, orig - principalPaid) }).eq('id', loan.id);
      if (error) setMsg(error.message); else location.reload();
      return;
    }
    const { data: created, error } = await s.from('loans').insert(row).select().single();
    if (error) { setMsg(error.message); return; }
    if (received && receivedAccount) {
      const acct = accounts.find((a) => a.id === receivedAccount);
      const { error: txErr } = await s.from('transactions').insert({
        user_id: user.id, type: 'loan_received', amount_original: orig,
        currency: acct?.currency || 'INR', exchange_rate: 1, amount_main: orig,
        date: start || new Date().toISOString().slice(0, 10), account_id: receivedAccount,
        loan_id: created.id, note: `Loan received — ${name.trim()}`,
      });
      if (txErr) { setMsg('Loan saved, but the receipt transaction failed: ' + txErr.message); return; }
    }
    location.href = `/loans/${created.id}`;
  }

  return (<div className="card space-y-2">
    <h2 className="font-bold">{isEdit ? 'Edit loan' : 'Add a loan / EMI'}</h2>
    <input placeholder="Loan name — e.g. Home Loan" value={name} onChange={(e) => setName(e.target.value)} />
    <input placeholder="Lender — e.g. HDFC Bank (optional)" value={lender} onChange={(e) => setLender(e.target.value)} />
    <div className="grid grid-cols-2 gap-2">
      <div><label className="text-sm text-slate-500">Original amount</label><input inputMode="decimal" value={original} onChange={(e) => setOriginal(e.target.value)} /></div>
      <div><label className="text-sm text-slate-500">Interest rate % / yr (optional)</label><input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} /></div>
      <div><label className="text-sm text-slate-500">Monthly EMI</label><input inputMode="decimal" value={emi} onChange={(e) => setEmi(e.target.value)} /></div>
      <div><label className="text-sm text-slate-500">EMI due day (1–31)</label><input inputMode="numeric" value={dueDay} onChange={(e) => setDueDay(e.target.value)} /></div>
      <div><label className="text-sm text-slate-500">Start date</label><input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></div>
      <div><label className="text-sm text-slate-500">End date (optional)</label><input type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></div>
    </div>
    <label className="text-sm text-slate-500">Pay EMIs from</label>
    <select value={payAccount} onChange={(e) => setPayAccount(e.target.value)}><option value="">Choose an account…</option>{accounts.filter((a) => a.type !== 'credit_card' && !a.archived).map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}</select>
    {!isEdit && (<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={received} onChange={(e) => setReceived(e.target.checked)} /> I received this money (credits an account — not counted as income)</label>)}
    {!isEdit && received && (<><label className="text-sm text-slate-500">Received into</label>
    <select value={receivedAccount} onChange={(e) => setReceivedAccount(e.target.value)}><option value="">Choose an account…</option>{accounts.filter((a) => a.type !== 'credit_card' && !a.archived).map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}</select></>)}
    {msg && <p className="text-red-600 text-sm">{msg}</p>}
    <button onClick={save} className="btn-primary">{isEdit ? 'Save loan' : 'Add loan'}</button>
  </div>);
}
