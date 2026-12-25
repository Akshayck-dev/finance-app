import { loadTables } from '../../lib/data';
import AccountManager from '../../components/AccountManager';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const { user, accounts, transactions } = await loadTables({ tables: ['accounts', 'transactions'] });
  if (!user) return <p className="card">Please <a className="underline text-emerald-600" href="/login">log in</a>.</p>;
  return (<div className="space-y-4"><h1 className="text-2xl font-bold">Accounts</h1>
    <p className="text-sm text-slate-500">Edit any account, or archive one — archived accounts keep their history but are hidden from Quick Add and new transactions. Balances are always derived from opening balance + transactions.</p>
    <AccountManager accounts={accounts} transactions={transactions} />
  </div>);
}
