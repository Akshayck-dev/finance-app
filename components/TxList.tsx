'use client';
import { fmt } from '../lib/types';
import Link from 'next/link';
import { createClient } from '../lib/supabase/client';
import type { Account, Category, Loan, Transaction } from '../lib/types';
export default function TxList({ txs, accounts, categories, loans = [], mainCurrency = 'INR' }: { txs: Transaction[]; accounts: Account[]; categories: Category[]; loans?: Loan[]; mainCurrency?: string }) {
  if (!txs.length) return (<div className="card text-center text-slate-500 py-8">No transactions yet.<br />Tap <b>+</b> to add your first one — it takes under 10 seconds.</div>);
  const name = (id: string | null) => accounts.find((a) => a.id === id)?.name ?? '—';
  const cat = (id: string | null) => categories.find((c) => c.id === id);
  const loanName = (id: string | null) => loans.find((l) => l.id === id)?.name;
  return (<div className="space-y-2">{txs.map((t) => {
    const isOut = ['expense', 'transfer', 'cc_repayment', 'loan_payment'].includes(t.type);
    const c = cat(t.category_id);
    const ln = loanName(t.loan_id);
    const multi = t.currency !== mainCurrency;
    return (<div key={t.id} className="card flex justify-between gap-3">
      <div><div className="font-semibold">{c ? `${c.icon} ${c.name}` : t.type.replace('_', ' ')}{ln ? ` · ${ln}` : ''}</div>
      <div className="text-sm text-slate-500">{t.date} · {name(t.account_id)}{t.to_account_id ? ` → ${name(t.to_account_id)}` : ''}{t.note ? ` · ${t.note}` : ''}</div>
      {multi && <div className="text-xs text-slate-500">Original: {fmt(t.amount_original, t.currency)} · rate {t.exchange_rate}</div>}
      {t.type === 'loan_payment' && <div className="text-xs text-slate-500">Principal {fmt(t.principal_amount ?? t.amount_main, mainCurrency)} · Interest {fmt(t.interest_amount ?? 0, mainCurrency)}</div>}
      </div>
      <div className="text-right"><div className={`font-bold whitespace-nowrap ${isOut ? 'text-red-600' : 'text-emerald-600'}`}>{isOut ? '−' : '+'}{fmt(t.amount_main, mainCurrency)}</div>
      <div className="text-xs mt-1"><Link className="text-emerald-600 underline mr-2" href={`/transactions/${t.id}/edit`}>Edit</Link><button className="text-red-600 underline" onClick={async () => { if (!confirm('Delete this transaction? Balances, loan balances and reports will recalculate.')) return; const s = createClient(); if (s) { await s.from('transactions').delete().eq('id', t.id); if (t.loan_id) { const { data: pays } = await s.from('transactions').select('principal_amount,amount_main').eq('loan_id', t.loan_id).eq('type', 'loan_payment'); const { data: loanRows } = await s.from('loans').select('original_amount').eq('id', t.loan_id).single(); if (loanRows) { const principalPaid = (pays ?? []).reduce((sum: number, p: any) => sum + Number(p.principal_amount ?? p.amount_main), 0); const remaining = Math.max(0, Number(loanRows.original_amount) - principalPaid); await s.from('loans').update({ remaining_balance: remaining, status: remaining <= 0 ? 'paid_off' : 'active' }).eq('id', t.loan_id); } } location.reload(); } }}>Delete</button></div></div>
    </div>);
  })}</div>);
}
