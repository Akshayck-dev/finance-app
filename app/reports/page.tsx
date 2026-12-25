import { loadTables } from '../../lib/data';
import { summarizeMonth, byCategory, byAccount, budgetStatuses } from '../../lib/calculations';
import { fmt as fmt2 } from '../../lib/types';
export const dynamic = 'force-dynamic';
export default async function Page({ searchParams }: { searchParams: { month?: string } }) {
  const { user, profile, accounts, categories, transactions, budgets } = await loadTables({ tables: ['profile', 'accounts', 'categories', 'transactions', 'budgets'] });
  if (!user) return <p className="card">Please <a className="underline text-emerald-600" href="/login">log in</a>.</p>;
  const month = searchParams.month || new Date().toISOString().slice(0, 7);
  const cur = profile?.main_currency || 'INR';
  const s = summarizeMonth(transactions, month);
  const [y, m] = month.split('-').map(Number);
  const prev = new Date(y, m - 2, 1).toISOString().slice(0, 7);
  const ps = summarizeMonth(transactions, prev);
  const cats = byCategory(transactions, month, categories);
  const budgetStats = budgetStatuses(budgets, transactions, categories, month);
  const byMethod = byAccount(transactions, month, accounts);
  const monthTxs = transactions.filter((t) => t.date.slice(0, 7) === month && !t.parent_transaction_id);
  const emiPrincipal = monthTxs.filter((t) => t.type === 'loan_payment').reduce((s, t) => s + Number(t.principal_amount ?? t.amount_main), 0);
  const emiInterest = monthTxs.filter((t) => t.type === 'loan_payment').reduce((s, t) => s + Number(t.interest_amount ?? 0), 0);
  const spentByMethod = accounts.map((a) => {
    const out = monthTxs.filter((t) => t.account_id === a.id && t.type === 'expense').reduce((s, t) => s + t.amount_main, 0)
      - monthTxs.filter((t) => t.account_id === a.id && t.type === 'refund').reduce((s, t) => s + t.amount_main, 0);
    return { accountId: a.id, name: a.name, type: a.type, total: out };
  }).filter((r) => r.total !== 0).sort((x, y) => y.total - x.total);
  const methodTotal = spentByMethod.reduce((s, r) => s + r.total, 0) || 1;
  const total = cats.reduce((a, c) => a + c.total, 0) || 1;
  return (<div className="space-y-4"><h1 className="text-2xl font-bold">Reports</h1>
  <form className="card flex gap-2 items-center"><label>Month</label><input type="month" name="month" defaultValue={month} /><button className="btn-primary !w-auto px-4">Show</button></form>
  <div className="card grid grid-cols-2 gap-3 text-center"><div><div className="text-emerald-600 font-bold text-xl">+{fmt2(s.income, cur)}</div><div className="text-slate-500 text-sm">Income</div></div><div><div className="text-red-600 font-bold text-xl">−{fmt2(s.expenses, cur)}</div><div className="text-slate-500 text-sm">Expenses (all accounts + cards)</div></div><div><div className="font-bold text-xl">−{fmt2(s.emis, cur)}</div><div className="text-slate-500 text-sm">EMIs · principal {fmt2(emiPrincipal, cur)} + interest {fmt2(emiInterest, cur)}</div></div><div><div className="font-bold text-xl">{fmt2(s.saved, cur)}</div><div className="text-slate-500 text-sm">Saved · {s.savingsRate === null ? '—' : `${(s.savingsRate * 100).toFixed(0)}%`}</div></div></div>
  <div className="card"><h2 className="font-bold mb-2">vs previous month ({prev})</h2><p className="text-sm">Income {fmt2(ps.income, cur)} → {fmt2(s.income, cur)} · Expenses {fmt2(ps.expenses, cur)} → {fmt2(s.expenses, cur)} · Saved {fmt2(ps.saved, cur)} → {fmt2(s.saved, cur)}</p></div>
  <div className="card"><h2 className="font-bold mb-2">Spending by category</h2>{cats.length === 0 ? <p className="text-slate-500 text-sm">No expenses this month.</p> : cats.map((c) => (<div key={c.categoryId} className="mb-2"><div className="flex justify-between text-sm"><span>{c.name}</span><b>{fmt2(c.total, cur)}</b></div><div className="h-2 bg-slate-100 dark:bg-slate-800 rounded"><div className="h-2 rounded" style={{ width: `${Math.min(100, (c.total / total) * 100)}%`, background: c.color }} /></div></div>))}</div>
  <div className="card"><h2 className="font-bold mb-2">Budgets vs actual</h2>{budgetStats.length === 0 ? <p className="text-slate-500 text-sm">No budgets for this month. <a className="underline text-emerald-600" href={`/budgets?month=${month}`}>Set one →</a></p> : budgetStats.map((b) => (<div key={b.categoryId} className="mb-2"><div className="flex justify-between text-sm"><span>{b.name}</span><b className={b.status === 'over' ? 'text-red-600' : ''}>{fmt2(b.spent, cur)} of {fmt2(b.limit, cur)} ({Math.round(b.pct * 100)}%)</b></div><div className="h-2 bg-slate-100 dark:bg-slate-800 rounded"><div className={`h-2 rounded ${b.status === 'over' ? 'bg-red-600' : b.status === 'near' ? 'bg-amber-500' : 'bg-emerald-600'}`} style={{ width: `${Math.min(100, b.pct * 100)}%` }} /></div></div>))}</div>
  <div className="card"><h2 className="font-bold mb-2">Money in / out by account</h2>{byMethod.map((a) => (<div key={a.accountId} className="flex justify-between py-1 text-sm"><span>{a.name}</span><span><span className="text-emerald-600">+{fmt2(a.in, cur)}</span> <span className="text-red-600">−{fmt2(a.out, cur)}</span></span></div>))}</div>
  <div className="card"><h2 className="font-bold mb-2">Spending by payment method</h2>{spentByMethod.length === 0 ? <p className="text-slate-500 text-sm">No expenses this month.</p> : spentByMethod.map((r) => (<div key={r.accountId} className="mb-2"><div className="flex justify-between text-sm"><span>{r.name} <span className="text-slate-400">({r.type})</span></span><b>{fmt2(r.total, cur)}</b></div><div className="h-2 bg-slate-100 dark:bg-slate-800 rounded"><div className="h-2 rounded bg-emerald-600" style={{ width: `${Math.min(100, (r.total / methodTotal) * 100)}%` }} /></div></div>))}<p className="text-sm text-slate-500 mt-2">Card purchases are counted on the purchase date; repayments are not expenses.</p></div>
  </div>);
}
