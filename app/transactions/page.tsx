import { loadTables } from '../../lib/data';
import TxList from '../../components/TxList';
import TxFilters from '../../components/TxFilters';
export const dynamic = 'force-dynamic';
export default async function Page({ searchParams }: { searchParams: { q?: string; type?: string } }) {
  const { user, profile, accounts, categories, transactions, loans } = await loadTables({ tables: ['profile', 'accounts', 'categories', 'transactions', 'loans'] });
  if (!user) return <p className="card">Please <a className="underline text-emerald-600" href="/login">log in</a>.</p>;
  const q = (searchParams.q || '').toLowerCase();
  const filtered = transactions.filter((t) => (!searchParams.type || t.type === searchParams.type) && (!q || (t.note || '').toLowerCase().includes(q) || categories.find((c) => c.id === t.category_id)?.name.toLowerCase().includes(q)));
  return (<div className="space-y-4"><h1 className="text-2xl font-bold">Transactions</h1><TxFilters />
  <p className="text-sm text-slate-500">{filtered.length} transaction(s). Use Edit / Delete on any row — balances and reports recalculate from transactions.</p>
  <TxList txs={filtered} accounts={accounts} categories={categories} loans={loans} mainCurrency={profile?.main_currency || 'INR'} /></div>);
}
