import Link from 'next/link';
import { loadTables } from '../lib/data';
const HOME_TABLES = ['profile', 'accounts', 'categories', 'transactions', 'loans', 'budgets', 'billReminders', 'billSnoozes'] as const;
import { deriveBalances, deriveLoanStats, summarizeMonth, totalOwedOnCards, budgetStatuses } from '../lib/calculations';
import { buildBillInstances } from '../lib/bills';
import { generateDueRecurring } from '../lib/generate-recurring';
import { fmt as fmt2 } from '../lib/types';
import QuickAdd from '../components/QuickAdd';
import TxList from '../components/TxList';
import { isSupabaseConfigured } from '../lib/supabase/client';
export const dynamic = 'force-dynamic';
export default async function Home() {
  if (!isSupabaseConfigured) return (<div className="card"><h1 className="text-xl font-bold">Setup needed</h1><p className="text-slate-500 mt-2">Add your Supabase URL and anon key to <code>.env.local</code> (see README), then restart. Or open <Link className="text-emerald-600 underline" href="/setup">/setup</Link>.</p></div>);
  const first = await loadTables({ tables: [...HOME_TABLES] });
  if (!first.user) return (<div className="card text-center py-10"><h1 className="text-2xl font-bold">Personal Finance</h1><p className="text-slate-500 mt-2">See where your money comes from, where it goes, and how much you save.</p><Link href="/login" className="btn-primary block mt-6">Log in</Link><Link href="/signup" className="btn-ghost block mt-2">Create account</Link></div>);
  // Recurring transactions are generated on Home load (idempotent — never duplicated).
  const gen = await generateDueRecurring();
  const { profile, accounts, categories, transactions, loans, budgets, billReminders, billSnoozes } = gen.generated > 0 ? await loadTables({ tables: [...HOME_TABLES] }) : first;
  const month = new Date().toISOString().slice(0, 7);
  const s = summarizeMonth(transactions, month);
  const balances = deriveBalances(accounts, transactions);
  const owed = totalOwedOnCards(accounts, transactions);
  const cur = profile?.main_currency || 'INR';
  const today = new Date().toISOString().slice(0, 10);
  const bills = buildBillInstances({ accounts, loans, billReminders, snoozes: billSnoozes, transactions, balances, today, mainCurrency: cur });
  const budgetStats = budgetStatuses(budgets, transactions, categories, month).filter((b) => b.status !== 'ok').slice(0, 3);
  const activeLoans = loans.filter((l) => l.status === 'active');
  const totalLoanRemaining = activeLoans.reduce((s, l) => s + deriveLoanStats(l, transactions).remaining, 0);
  return (<div className="space-y-4">
    <div><h1 className="text-2xl font-bold">Good day 👋</h1><p className="text-slate-500 text-sm">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} · {cur}</p></div>
    {gen.generated > 0 && (<div className="card border-emerald-300"><p className="text-sm">🔁 Generated {gen.generated} due recurring transaction{gen.generated === 1 ? '' : 's'} — they are now in your history and this month’s totals.</p></div>)}
    <div className="card"><div className="text-sm text-slate-500">Saved this month</div><div className={`text-3xl font-bold ${s.saved >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{fmt2(s.saved, cur)}</div>
    <div className="grid grid-cols-3 gap-2 mt-3 text-center text-sm"><div><div className="text-emerald-600 font-bold">+{fmt2(s.income, cur)}</div><div className="text-slate-500">Income</div></div><div><div className="text-red-600 font-bold">−{fmt2(s.expenses, cur)}</div><div className="text-slate-500">Expenses</div></div><div><div className="font-bold">−{fmt2(s.emis, cur)}</div><div className="text-slate-500">EMIs</div></div></div>
    <div className="text-sm text-slate-500 mt-2">Savings rate: {s.savingsRate === null ? '— (no income this month)' : `${(s.savingsRate * 100).toFixed(0)}%`}</div></div>
    <div className="card"><h2 className="font-bold mb-2">Accounts</h2>{accounts.filter((a) => !a.archived).length === 0 ? <p className="text-slate-500 text-sm">No accounts yet — add Bank 1, Bank 2 and your cards in Accounts.</p> : accounts.filter((a) => !a.archived).map((a) => (<div key={a.id} className="flex justify-between py-2 border-b last:border-0"><span>{a.name} <span className="text-slate-400 text-xs">({a.type})</span></span><b>{a.type === 'credit_card' ? `owes ${fmt2(balances.get(a.id) ?? 0, a.currency)}` : fmt2(balances.get(a.id) ?? 0, a.currency)}</b></div>))}
    <div className="text-sm text-slate-500">Total owed on cards: <b className="text-red-600">{fmt2(owed, cur)}</b></div></div>
    <div className="card"><h2 className="font-bold mb-2">Upcoming bills</h2>{bills.length === 0 ? <p className="text-slate-500 text-sm">Nothing due in the next 45 days.</p> : (<>
      {bills.slice(0, 5).map((b) => (<div key={b.key} className="flex justify-between py-1 text-sm"><span>{b.title} — {b.dueDate}{b.status === 'overdue' ? ' · overdue' : ''}</span><b>{fmt2(b.amount, b.currency)}</b></div>))}
    </>)}<Link href="/bills" className="text-emerald-600 underline text-sm">All bills →</Link></div>
    {budgetStats.length > 0 && (<div className="card"><div className="flex justify-between items-center mb-2"><h2 className="font-bold">Budgets — needs attention</h2><Link href="/budgets" className="text-emerald-600 underline text-sm">View budgets →</Link></div>
      {budgetStats.map((b) => (<div key={b.categoryId} className="mb-2"><div className="flex justify-between text-sm"><span>{b.name}</span><b className={b.status === 'over' ? 'text-red-600' : 'text-amber-600'}>{fmt2(b.spent, cur)} of {fmt2(b.limit, cur)} ({Math.round(b.pct * 100)}%)</b></div><div className="h-2 bg-slate-100 dark:bg-slate-800 rounded"><div className={`h-2 rounded ${b.status === 'over' ? 'bg-red-600' : 'bg-amber-500'}`} style={{ width: `${Math.min(100, b.pct * 100)}%` }} /></div></div>))}
    </div>)}
    <div className="card"><div className="grid grid-cols-3 gap-2 text-center text-sm">
      <Link href="/bills" className="py-2 rounded-xl border">🧾 Bills</Link>
      <Link href="/budgets" className="py-2 rounded-xl border">🎯 Budgets</Link>
      <Link href="/recurring" className="py-2 rounded-xl border">🔁 Recurring</Link>
    </div></div>
    {activeLoans.length > 0 && (<div className="card"><div className="flex justify-between items-center"><div><h2 className="font-bold">Loans</h2><p className="text-sm text-slate-500">{activeLoans.length} active · {fmt2(totalLoanRemaining, cur)} remaining</p></div><Link href="/loans" className="text-emerald-600 underline text-sm">View loans →</Link></div></div>)}
    <div><h2 className="font-bold mb-2">Recent transactions</h2><TxList txs={transactions.slice(0, 10)} accounts={accounts} categories={categories} loans={loans} mainCurrency={cur} /></div>
    <QuickAdd accounts={accounts} categories={categories} mainCurrency={cur} />
  </div>);
}
