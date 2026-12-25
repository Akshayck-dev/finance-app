import { loadTables } from '../../lib/data';
import BudgetsClient from '../../components/BudgetsClient';
export const dynamic = 'force-dynamic';
export default async function Page({ searchParams }: { searchParams: { month?: string } }) {
  const { user, profile, categories, transactions, budgets } = await loadTables({ tables: ['profile', 'categories', 'transactions', 'budgets'] });
  if (!user) return <p className="card">Please <a className="underline text-emerald-600" href="/login">log in</a>.</p>;
  const month = searchParams.month || new Date().toISOString().slice(0, 7);
  const cur = profile?.main_currency || 'INR';
  return (<div className="space-y-4"><h1 className="text-2xl font-bold">Budgets</h1>
    <form className="card flex gap-2 items-center"><label>Month</label><input type="month" name="month" defaultValue={month} /><button className="btn-primary !w-auto px-4">Show</button></form>
    <BudgetsClient budgets={budgets} transactions={transactions} categories={categories} month={month} mainCurrency={cur} />
  </div>);
}
