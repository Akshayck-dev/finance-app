'use client';
import { useState } from 'react';
import { createClient } from '../lib/supabase/client';
import type { Category, Profile } from '../lib/types';
import { SUPPORTED_CURRENCIES } from '../lib/types';
export default function SettingsClient({ profile, categories }: { profile: Profile | null; categories: Category[] }) {
  const [currency, setCurrency] = useState(profile?.main_currency || 'INR');
  const [dark, setDark] = useState(false);
  const [msg, setMsg] = useState('');
  async function saveCurrency() { const s = createClient(); if (!s) return; const { data: { user } } = await s.auth.getUser(); if (!user) return; const { error } = await s.from('profiles').update({ main_currency: currency }).eq('id', user.id); setMsg(error ? error.message : 'Currency saved.'); }
  async function seed() {
    const s = createClient(); if (!s) return; const { data: { user } } = await s.auth.getUser(); if (!user) return;
    if (!confirm('Load the test example? This creates Bank 1, Bank 2, Card A, a ₹20,000 test loan and the 6 test transactions. Delete them any time.')) return;
    const ins = async (tbl: string, row: any) => { const { data, error } = await s.from(tbl).insert(row).select().single(); if (error) throw new Error(error.message); return data; };
    try {
      const b1: any = await ins('accounts', { user_id: user.id, type: 'bank', name: 'Bank 1', currency: 'INR', opening_balance: 0 });
      const b2: any = await ins('accounts', { user_id: user.id, type: 'bank', name: 'Bank 2', currency: 'INR', opening_balance: 0 });
      const card: any = await ins('accounts', { user_id: user.id, type: 'credit_card', name: 'Card A', currency: 'INR', opening_balance: 0, credit_limit: 50000 });
      const loan: any = await ins('loans', { user_id: user.id, name: 'Test Loan', lender: 'Test Bank', original_amount: 20000, remaining_balance: 20000, monthly_emi: 1500 });
      const cat = (n: string) => categories.find((c) => c.name === n)?.id ?? null;
      const today = new Date().toISOString().slice(0, 10);
      const tx = (type: string, amount: number, account_id: string, to_account_id: string | null, category_id: string | null, loan_id: string | null, note: string, principal: number | null = null) => ({ user_id: user.id, type, amount_original: amount, currency: 'INR', exchange_rate: 1, amount_main: amount, date: today, account_id, to_account_id, category_id, loan_id, note, principal_amount: principal });
      await s.from('transactions').insert([
        tx('income', 10000, b1.id, null, cat('Salary'), null, 'Test example — Salary'),
        tx('transfer', 3000, b1.id, b2.id, null, null, 'Test example — transfer'),
        tx('expense', 500, b2.id, null, cat('Groceries'), null, 'Test example — Groceries'),
        tx('expense', 1000, card.id, null, cat('Shopping'), null, 'Test example — Shopping on Card A'),
        tx('cc_repayment', 1000, b1.id, card.id, null, null, 'Test example — repay Card A'),
        tx('loan_payment', 1500, b1.id, null, null, loan.id, 'Test example — Loan EMI (all principal)', 1500),
      ]);
      setMsg('Test example loaded. Expected: income ₹10,000; expenses ₹1,500; EMIs ₹1,500; saved ₹7,000; Bank 1 ₹4,500; Bank 2 ₹2,500; Card A owes ₹0; Loan ₹18,500.');
    } catch (e: any) { setMsg(e.message); }
  }
  async function logout() { const s = createClient(); await s?.auth.signOut(); location.href = '/login'; }
  async function deleteAccount() {
    if (!confirm('Delete your account and ALL your data? This cannot be undone.')) return;
    const s = createClient(); if (!s) return;
    const res = await fetch('/api/delete-account', { method: 'POST' });
    if (!res.ok) { setMsg('Could not delete via the server. Your data rows were not deleted — contact support / delete the user in Supabase Auth.'); return; }
    await s.auth.signOut(); location.href = '/signup';
  }
  return (<div className="space-y-4">
    <div className="card space-y-2"><b>Main currency</b><select value={currency} onChange={(e) => setCurrency(e.target.value)}>{SUPPORTED_CURRENCIES.map((c) => (<option key={c.code} value={c.code}>{c.code} — {c.name}</option>))}</select><button onClick={saveCurrency} className="btn-primary">Save currency</button></div>
    <div className="card space-y-2"><b>Dark mode</b><button className="btn-ghost" onClick={() => { const d = !dark; setDark(d); document.documentElement.classList.toggle('dark', d); localStorage.setItem('pf-dark', d ? '1' : '0'); }}>Toggle dark / light</button></div>
    <div className="card space-y-2"><b>Test example</b><p className="text-sm text-slate-500">Loads Bank 1, Bank 2, Card A and the 6-transaction test case. Clearly labelled “Test example” — delete any of them in Transactions / Accounts.</p><button onClick={seed} className="btn-ghost">Load test example</button></div>
    {msg && <p className="text-sm text-emerald-700">{msg}</p>}
    <button onClick={logout} className="btn-ghost">Log out</button>
    <button onClick={deleteAccount} className="w-full py-3 rounded-xl bg-red-600 text-white font-semibold">Delete account &amp; all my data</button>
  </div>);
}
