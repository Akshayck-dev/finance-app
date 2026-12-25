import { loadTables } from '../../../../lib/data';
import EditTxForm from '../../../../components/EditTxForm';
export const dynamic = 'force-dynamic';
export default async function Page({ params }: { params: { id: string } }) {
  const { user, profile, accounts, categories, transactions, loans } = await loadTables({ tables: ['profile', 'accounts', 'categories', 'transactions', 'loans'] });
  if (!user) return <p className="card">Please log in.</p>;
  const tx = transactions.find((t) => t.id === params.id);
  if (!tx) return <p className="card">Transaction not found.</p>;
  return (<div className="space-y-4"><h1 className="text-2xl font-bold">Edit transaction</h1><p className="text-sm text-slate-500">Saving recalculates all balances and reports — the old amount is replaced, not added on top.</p><EditTxForm tx={tx} accounts={accounts} categories={categories} loans={loans} mainCurrency={profile?.main_currency || 'INR'} /></div>);
}
