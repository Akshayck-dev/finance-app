import Link from 'next/link';
import { loadTables } from '../../lib/data';
import { deriveLoanStats } from '../../lib/calculations';
import { fmt } from '../../lib/types';
import LoanForm from '../../components/LoanForm';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const { user, profile, accounts, transactions, loans } = await loadTables({ tables: ['profile', 'accounts', 'transactions', 'loans'] });
  if (!user) return <p className="card">Please <a className="underline text-emerald-600" href="/login">log in</a>.</p>;
  const cur = profile?.main_currency || 'INR';
  const active = loans.filter((l) => l.status === 'active');
  const closed = loans.filter((l) => l.status !== 'active');
  const totalRemaining = active.reduce((s, l) => s + deriveLoanStats(l, transactions).remaining, 0);
  const totalPaid = active.reduce((s, l) => s + deriveLoanStats(l, transactions).principalPaid, 0);
  return (<div className="space-y-4"><h1 className="text-2xl font-bold">Loans &amp; EMIs</h1>
    <div className="card grid grid-cols-2 gap-3 text-center">
      <div><div className="font-bold text-xl text-red-600">{fmt(totalRemaining, cur)}</div><div className="text-slate-500 text-sm">Total remaining</div></div>
      <div><div className="font-bold text-xl">{fmt(totalPaid, cur)}</div><div className="text-slate-500 text-sm">Principal paid so far</div></div>
    </div>
    <LoanForm accounts={accounts} />
    {loans.length === 0 && <div className="card text-slate-500 text-center py-8">No loans yet. Add one above — EMIs you mark as paid appear on their own line in Home and Reports, separate from everyday expenses.</div>}
    {[...active, ...closed].map((l) => {
      const st = deriveLoanStats(l, transactions);
      return (<Link key={l.id} href={`/loans/${l.id}`} className="card block">
        <div className="flex justify-between gap-3"><div><b>{l.name}</b>{l.status !== 'active' ? <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700">{l.status === 'paid_off' ? 'Paid off' : 'Closed'}</span> : null}<div className="text-sm text-slate-500">{l.lender || 'No lender'} · EMI {l.monthly_emi ? fmt(l.monthly_emi, cur) : '—'}{l.due_day ? ` · due day ${l.due_day}` : ''}</div></div>
        <div className="text-right"><b>{fmt(st.remaining, cur)}</b><div className="text-sm text-slate-500">left of {fmt(l.original_amount, cur)}</div></div></div>
        <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded mt-3"><div className="h-2 rounded bg-emerald-600" style={{ width: `${Math.min(100, st.progress * 100)}%` }} /></div>
        <div className="flex justify-between text-sm text-slate-500 mt-1"><span>Paid {fmt(st.paidSoFar, cur)} ({Math.round(st.progress * 100)}%)</span><span>{st.installmentsLeft === null ? '' : st.installmentsLeft === 0 ? 'No instalments left' : `${st.installmentsLeft} instalment${st.installmentsLeft === 1 ? '' : 's'} left`}{st.interestPaid > 0 ? ` · interest paid ${fmt(st.interestPaid, cur)}` : ''}</span></div>
      </Link>);
    })}
  </div>);
}
