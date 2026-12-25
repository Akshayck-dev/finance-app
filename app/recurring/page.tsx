import { loadTables } from '../../lib/data';
import RecurringForm, { RecurringRow } from '../../components/RecurringForm';
import GenerateDueButton from '../../components/GenerateDueButton';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const { user, profile, accounts, categories, loans, recurring } = await loadTables({ tables: ['profile', 'accounts', 'categories', 'loans', 'recurring'] });
  if (!user) return <p className="card">Please <a className="underline text-emerald-600" href="/login">log in</a>.</p>;
  const cur = profile?.main_currency || 'INR';
  return (<div className="space-y-4"><h1 className="text-2xl font-bold">Recurring</h1>
    <p className="text-sm text-slate-500">Income, expenses, transfers and card repayments that repeat. Due instances are generated when you open Home — one per due date, never duplicated — or with the button below.</p>
    <div className="card"><GenerateDueButton /></div>
    <RecurringForm accounts={accounts} categories={categories} loans={loans} mainCurrency={cur} />
    {recurring.length === 0 && <div className="card text-slate-500 text-center py-8">No recurring transactions yet. Add one above — for example, a monthly ₹500 groceries expense or your salary.</div>}
    {recurring.map((r) => (<RecurringRow key={r.id} rec={r} accounts={accounts} categories={categories} loans={loans} />))}
    <p className="text-xs text-slate-400">Deleting a rule keeps the transactions it already generated. Pausing stops future instances. Skipping one occurrence never creates it later.</p>
  </div>);
}
