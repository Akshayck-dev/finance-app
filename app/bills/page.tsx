import { loadTables } from '../../lib/data';
import { buildBillInstances } from '../../lib/bills';
import { deriveBalances } from '../../lib/calculations';
import BillPayForm from '../../components/BillPayForm';
import BillReminderForm from '../../components/BillReminderForm';
import BillsClient from '../../components/BillsClient';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const { user, profile, accounts, loans, transactions, billReminders, billSnoozes, categories } = await loadTables({ tables: ['profile', 'accounts', 'categories', 'transactions', 'loans', 'billReminders', 'billSnoozes'] });
  if (!user) return <p className="card">Please <a className="underline text-emerald-600" href="/login">log in</a>.</p>;
  const cur = profile?.main_currency || 'INR';
  const today = new Date().toISOString().slice(0, 10);
  const balances = deriveBalances(accounts, transactions);
  const instances = buildBillInstances({ accounts, loans, billReminders, snoozes: billSnoozes, transactions, balances, today, mainCurrency: cur });
  const overdue = instances.filter((i) => i.status === 'overdue');
  return (<div className="space-y-4"><h1 className="text-2xl font-bold">Bills</h1>
    <p className="text-sm text-slate-500">Card bills, loan EMIs and your own bill reminders — in one place. Marking one as paid creates the matching transaction, so it disappears from here and shows up in Reports. Snoozing or dismissing hides one occurrence only; the bill itself stays.</p>
    {overdue.length > 0 && <div className="card border-red-300"><b className="text-red-600">{overdue.length} overdue</b><p className="text-sm text-slate-500">Pay these first — card bills and EMIs can add interest and fees.</p></div>}
    {instances.length === 0 && <div className="card text-slate-500 text-center py-8">Nothing due in the next 45 days. Add a bill reminder below, or set a due day on a card (Accounts) or a loan (Loans).</div>}
    {instances.map((inst) => (<BillPayForm key={inst.key} inst={inst} accounts={accounts} loans={loans} transactions={transactions} mainCurrency={cur} />))}
    <BillReminderForm accounts={accounts} categories={categories} loans={loans} mainCurrency={cur} />
    <BillsClient billReminders={billReminders} accounts={accounts} categories={categories} loans={loans} mainCurrency={cur} />
  </div>);
}
