'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
export default function TxFilters() { const r = useRouter(); const sp = useSearchParams(); const [q, setQ] = useState(sp.get('q') || '');
  return (<div className="flex gap-2"><input placeholder="Search notes / categories…" value={q} onChange={(e) => { setQ(e.target.value); r.replace(`/transactions?q=${encodeURIComponent(e.target.value)}`); }} />
  <select value={sp.get('type') || ''} onChange={(e) => r.replace(`/transactions?type=${e.target.value}&q=${encodeURIComponent(q)}`)}><option value="">All types</option><option value="income">Income</option><option value="expense">Expense</option><option value="transfer">Transfer</option><option value="cc_repayment">Card repayment</option><option value="refund">Refund</option><option value="loan_payment">Loan / EMI payment</option><option value="loan_received">Loan received</option></select></div>); }
