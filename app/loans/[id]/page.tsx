import { notFound } from 'next/navigation';
import { loadTables } from '../../../lib/data';
import { deriveLoanStats } from '../../../lib/calculations';
import { fmt } from '../../../lib/types';
import LoanForm from '../../../components/LoanForm';
import EmiPaymentForm from '../../../components/EmiPaymentForm';
import TxList from '../../../components/TxList';
export const dynamic = 'force-dynamic';
export default async function Page({ params }: { params: { id: string } }) {
  const { user, profile, accounts, categories, transactions, loans } = await loadTables({ tables: ['profile', 'accounts', 'categories', 'transactions', 'loans'] });
  if (!user) return <p className="card">Please <a className="underline text-emerald-600" href="/login">log in</a>.</p>;
  const loan = loans.find((l) => l.id === params.id);
  if (!loan) notFound();
  const cur = profile?.main_currency || 'INR';
  const st = deriveLoanStats(loan, transactions);
  const history = transactions.filter((t) => t.loan_id === loan.id);
  return (<div className="space-y-4">
    <h1 className="text-2xl font-bold">{loan.name}</h1>
    <div className="card grid grid-cols-2 gap-3 text-center">
      <div><div className="font-bold text-xl text-red-600">{fmt(st.remaining, cur)}</div><div className="text-slate-500 text-sm">Remaining</div></div>
      <div><div className="font-bold text-xl">{fmt(st.paidSoFar, cur)}</div><div className="text-slate-500 text-sm">Principal paid</div></div>
      <div><div className="font-bold text-xl">{fmt(st.interestPaid, cur)}</div><div className="text-slate-500 text-sm">Interest paid</div></div>
      <div><div className="font-bold text-xl">{st.installmentsLeft === null ? '—' : st.installmentsLeft}</div><div className="text-slate-500 text-sm">Instalments left</div></div>
    </div>
    <div className="card"><div className="flex justify-between text-sm mb-1"><span>Progress — {Math.round(st.progress * 100)}% paid</span><span>{fmt(loan.original_amount, cur)} original</span></div>
      <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded"><div className="h-2 rounded bg-emerald-600" style={{ width: `${Math.min(100, st.progress * 100)}%` }} /></div>
      <p className="text-sm text-slate-500 mt-2">Lender: {loan.lender || '—'} · Rate: {loan.interest_rate != null ? `${loan.interest_rate}% / yr` : '—'} · EMI: {loan.monthly_emi ? fmt(loan.monthly_emi, cur) : '—'} · Due day: {loan.due_day ?? '—'} · {loan.start_date || '—'} → {loan.end_date || '—'} · Status: {loan.status}</p></div>
    {loan.status === 'active' && <EmiPaymentForm loan={loan} accounts={accounts} transactions={transactions} mainCurrency={cur} />}
    <LoanForm accounts={accounts} loan={loan} />
    <div><h2 className="font-bold mb-2">Payment history ({history.length})</h2>
      <TxList txs={history} accounts={accounts} categories={categories} loans={loans} mainCurrency={cur} /></div>
  </div>);
}
