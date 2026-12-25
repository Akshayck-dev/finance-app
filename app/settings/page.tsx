import { loadTables } from '../../lib/data';
import SettingsClient from '../../components/SettingsClient';
import CategoryManager from '../../components/CategoryManager';
import ExportForm from '../../components/ExportForm';
import { SUPPORTED_CURRENCIES } from '../../lib/types';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const { user, profile, categories } = await loadTables({ tables: ['profile', 'categories'] });
  if (!user) return <p className="card">Please <a className="underline text-emerald-600" href="/login">log in</a>.</p>;
  const cur = profile?.main_currency || 'INR';
  return (<div className="space-y-4"><h1 className="text-2xl font-bold">Settings</h1>
  <div className="card"><b>Plan ahead</b><p className="text-sm text-slate-500 mb-2">Recurring transactions, monthly budgets and bill reminders.</p><p className="text-sm"><a className="underline text-emerald-600" href="/recurring">Recurring →</a> · <a className="underline text-emerald-600" href="/budgets">Budgets →</a> · <a className="underline text-emerald-600" href="/bills">Bills →</a></p></div>
  <div className="card"><b>Profile</b><p className="text-sm text-slate-500">{user.email}</p><p className="text-sm">Main currency: <b>{cur}</b> ({SUPPORTED_CURRENCIES.find((c) => c.code === cur)?.name || cur}) — change it below. Reports use this currency; old amounts are frozen in their original currency + rate, so changing the main currency later does not rewrite history. Each account can also have its own currency (Accounts → Edit).</p></div>
  <SettingsClient profile={profile} categories={categories} />
  <div className="card"><b>Categories</b><p className="text-sm text-slate-500 mb-3">Add, rename, change the icon/color, or archive a category. Archived categories keep their history but disappear from Quick Add.</p><CategoryManager categories={categories} /></div>
  <div className="card"><b>CSV export</b><ExportForm /></div>
  </div>);
}
