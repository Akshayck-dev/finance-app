'use client';
import { useEffect, useState } from 'react';
import { createClient } from '../lib/supabase/client';
import type { Account, Category } from '../lib/types';
import { CURRENCY_CODES, fmt } from '../lib/types';
import { convertToMain } from '../lib/calculations';
const KEYS = ['1','2','3','4','5','6','7','8','9','.','0','⌫'];
type QType = 'expense' | 'income' | 'transfer' | 'cc_repayment';
export default function QuickAdd({ accounts, categories, mainCurrency = 'INR' }: { accounts: Account[]; categories: Category[]; mainCurrency?: string }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<QType>('expense');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [note, setNote] = useState('');
  const [currency, setCurrency] = useState(mainCurrency);
  const [rate, setRate] = useState('1');
  const [msg, setMsg] = useState('');
  const activeAccounts = accounts.filter((a) => !a.archived);
  useEffect(() => {
    setAccountId(localStorage.getItem('pf-last-account') || activeAccounts[0]?.id || '');
    setCategoryId(localStorage.getItem('pf-last-category') || categories.find((c) => c.name === 'Groceries')?.id || '');
  }, [accounts, categories]);
  const account = activeAccounts.find((a) => a.id === accountId);
  function onAccount(id: string) {
    setAccountId(id);
    const a = activeAccounts.find((x) => x.id === id);
    if (a) { setCurrency(a.currency || mainCurrency); setRate(a.currency === mainCurrency ? '1' : rate); }
  }
  function press(k: string) {
    if (k === '⌫') setAmount((a) => a.slice(0, -1));
    else if (k === '.' && amount.includes('.')) return;
    else if (amount.replace('.', '').length >= 9) return;
    else setAmount((a) => a + k);
  }
  const amt = parseFloat(amount) || 0;
  const rateNum = parseFloat(rate) || 0;
  const converted = currency === mainCurrency ? amt : convertToMain(amt, rateNum);
  async function save() {
    const supabase = createClient(); if (!supabase) return;
    if (!amt || !accountId) { setMsg('Enter an amount and pick an account.'); return; }
    if ((type === 'transfer' || type === 'cc_repayment') && (!toAccountId || toAccountId === accountId)) { setMsg('Pick a different destination account.'); return; }
    if (currency !== mainCurrency && (!rateNum || rateNum <= 0)) { setMsg('Enter the exchange rate to ' + mainCurrency + '.'); return; }
    const { data: { user } } = await supabase.auth.getUser(); if (!user) return;
    const { error } = await supabase.from('transactions').insert({
      user_id: user.id, type, amount_original: amt, currency,
      exchange_rate: currency === mainCurrency ? 1 : rateNum, amount_main: converted,
      date: new Date().toISOString().slice(0, 10), account_id: accountId,
      to_account_id: (type === 'transfer' || type === 'cc_repayment') ? toAccountId : null,
      category_id: (type === 'expense' || type === 'income') ? (categoryId || null) : null,
      note: note || null,
    });
    if (error) setMsg(error.message); else { localStorage.setItem('pf-last-account', accountId); localStorage.setItem('pf-last-category', categoryId); setOpen(false); setAmount(''); setNote(''); window.location.reload(); }
  }
  const typeBtn = (t: QType, label: string, activeCls: string) => (
    <button key={t} onClick={() => setType(t)} className={`py-3 rounded-xl font-semibold capitalize ${type === t ? activeCls + ' text-white' : 'border'}`}>{label}</button>
  );
  return (<>
    <button onClick={() => setOpen(true)} aria-label="Add transaction" className="fixed bottom-24 right-4 z-50 w-16 h-16 rounded-full bg-emerald-600 text-white text-3xl shadow-lg active:scale-95">+</button>
    {open && (<div className="fixed inset-0 z-50 bg-black/50 flex items-end justify-center" onClick={() => setOpen(false)}><div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-t-3xl p-5 pb-8 max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
      <h2 className="text-lg font-bold mb-3">Quick add — under 10 seconds</h2>
      <div className="grid grid-cols-4 gap-2 mb-3">
        {typeBtn('expense', 'Expense', 'bg-red-600')}
        {typeBtn('income', 'Income', 'bg-emerald-600')}
        {typeBtn('transfer', 'Transfer', 'bg-blue-600')}
        {typeBtn('cc_repayment', 'Repay card', 'bg-violet-600')}
      </div>
      <p className="text-xs text-slate-500 mb-2">{type === 'transfer' ? 'Moving money between your own accounts is not income or an expense.' : type === 'cc_repayment' ? 'A card repayment is not an expense — it lowers the bank balance and the amount owed.' : ''}</p>
      <div className="text-4xl font-bold text-center py-3">{fmt(amt, currency)}</div>
      {currency !== mainCurrency && <p className="text-center text-sm text-slate-500 mb-2">≈ {fmt(converted, mainCurrency)} in your main currency (rate {rateNum || '?'}) — this converted amount is frozen on the transaction.</p>}
      <div className="grid grid-cols-3 gap-2 mb-3">{KEYS.map((k) => (<button key={k} onClick={() => press(k)} className="py-4 text-xl bg-slate-100 dark:bg-slate-800 rounded-xl active:scale-95">{k}</button>))}</div>
      <label className="text-sm text-slate-500">{type === 'cc_repayment' ? 'Pay from (bank account)' : 'Account / card'}</label>
      <select value={accountId} onChange={(e) => onAccount(e.target.value)}>{activeAccounts.map((a) => (<option key={a.id} value={a.id}>{a.name} ({a.type})</option>))}</select>
      {(type === 'transfer' || type === 'cc_repayment') && (<><label className="text-sm text-slate-500">{type === 'transfer' ? 'To account' : 'To card'}</label>
      <select value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}><option value="">Choose…</option>{activeAccounts.filter((a) => a.id !== accountId && (type === 'transfer' ? true : a.type === 'credit_card')).map((a) => (<option key={a.id} value={a.id}>{a.name} ({a.type})</option>))}</select></>)}
      {(type === 'expense' || type === 'income') && (<><label className="text-sm text-slate-500">Category</label>
      <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>{categories.filter((c) => c.kind === type && !c.archived).map((c) => (<option key={c.id} value={c.id}>{c.icon} {c.name}</option>))}</select></>)}
      <div className="grid grid-cols-2 gap-2 mt-2">
        <div><label className="text-sm text-slate-500">Currency</label>
        <select value={currency} onChange={(e) => { setCurrency(e.target.value); if (e.target.value === mainCurrency) setRate('1'); }}>{CURRENCY_CODES.map((c) => (<option key={c} value={c}>{c}</option>))}</select></div>
        <div><label className="text-sm text-slate-500">Rate → {mainCurrency} (editable)</label>
        <input inputMode="decimal" value={rate} disabled={currency === mainCurrency} onChange={(e) => setRate(e.target.value)} /></div>
      </div>
      <p className="text-xs text-slate-500 mt-1">Rate 1 {currency} = {rate || '?'} {mainCurrency}. Changing rates later never rewrites this transaction.</p>
      <input className="mt-2" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      {msg && <p className="text-red-600 text-sm mt-2">{msg}</p>}
      <button onClick={save} className="btn-primary mt-3">Save {type === 'cc_repayment' ? 'repayment' : type}</button>
      <button onClick={() => setOpen(false)} className="btn-ghost mt-2">Cancel</button>
    </div></div>)}
  </>);
}
