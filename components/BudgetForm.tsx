'use client';
import { useState } from 'react';
import { createClient } from '../lib/supabase/client';
import type { Budget, Category } from '../lib/types';

export default function BudgetForm({ categories, budgets, month }: { categories: Category[]; budgets: Budget[]; month: string }) {
  const [categoryId, setCategoryId] = useState('');
  const [limit, setLimit] = useState('');
  const [msg, setMsg] = useState('');
  const expenseCats = categories.filter((c) => c.kind === 'expense' && !c.archived);
  const existing = budgets.find((b) => b.category_id === categoryId && b.month === month);

  async function save() {
    const s = createClient(); if (!s) return;
    const lim = parseFloat(limit);
    if (!categoryId || !lim || lim <= 0) { setMsg('Pick a category and enter a limit above 0.'); return; }
    const { data: { user } } = await s.auth.getUser(); if (!user) return;
    const { error } = existing
      ? await s.from('budgets').update({ limit_main: lim }).eq('id', existing.id)
      : await s.from('budgets').insert({ user_id: user.id, category_id: categoryId, month, limit_main: lim });
    if (error) setMsg(error.message); else window.location.reload();
  }
  async function copyLastMonth() {
    const s = createClient(); if (!s) return;
    const [y, m] = month.split('-').map(Number);
    const prev = new Date(y, m - 2, 1).toISOString().slice(0, 7);
    const prevBudgets = budgets.filter((b) => b.month === prev);
    if (prevBudgets.length === 0) { setMsg(`No budgets in ${prev} to copy.`); return; }
    const { data: { user } } = await s.auth.getUser(); if (!user) return;
    const rows = prevBudgets
      .filter((b) => !budgets.some((x) => x.category_id === b.category_id && x.month === month))
      .map((b) => ({ user_id: user.id, category_id: b.category_id, month, limit_main: b.limit_main }));
    if (rows.length === 0) { setMsg('This month already has all of last month’s budgets.'); return; }
    const { error } = await s.from('budgets').insert(rows);
    if (error) setMsg(error.message); else window.location.reload();
  }
  return (<div className="card space-y-2">
    <h2 className="font-bold">Set a monthly budget</h2>
    <p className="text-xs text-slate-500">Budgets are in your main currency and count everyday spending only — card purchases count, transfers and card repayments do not, refunds reduce spending, and loan/EMI payments are separate.</p>
    <label className="text-sm text-slate-500">Category</label>
    <select value={categoryId} onChange={(e) => { setCategoryId(e.target.value); const b = budgets.find((x) => x.category_id === e.target.value && x.month === month); setLimit(b ? String(b.limit_main) : ''); }}>
      <option value="">Choose…</option>{expenseCats.map((c) => (<option key={c.id} value={c.id}>{c.icon} {c.name}</option>))}
    </select>
    <label className="text-sm text-slate-500">Monthly limit</label>
    <input inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} placeholder="1000" />
    {existing && <p className="text-xs text-slate-500">This category already has a budget this month — saving updates it.</p>}
    {msg && <p className="text-red-600 text-sm">{msg}</p>}
    <button onClick={save} className="btn-primary">Save budget</button>
    <button onClick={copyLastMonth} className="btn-ghost">Copy last month’s budgets</button>
  </div>);
}

export function BudgetRow({ status, onDelete }: { status: { categoryId: string; name: string; color: string; limit: number; spent: number; remaining: number; pct: number; status: 'ok' | 'near' | 'over' }; onDelete: (categoryId: string) => void }) {
  const bar = status.status === 'over' ? 'bg-red-600' : status.status === 'near' ? 'bg-amber-500' : 'bg-emerald-600';
  return (<div className="card">
    <div className="flex justify-between gap-2"><div><b>{status.name}</b><div className="text-sm text-slate-500">Spent {status.spent.toLocaleString('en-IN')} of {status.limit.toLocaleString('en-IN')} · {Math.round(status.pct * 100)}% used</div></div>
    <div className="text-right"><b className={status.status === 'over' ? 'text-red-600' : ''}>{status.remaining >= 0 ? `${status.remaining.toLocaleString('en-IN')} left` : `${Math.abs(status.remaining).toLocaleString('en-IN')} over`}</b>
    <div className="text-xs">{status.status === 'over' ? '⚠️ Over budget' : status.status === 'near' ? '⚠️ Almost at your limit' : 'On track'}</div></div></div>
    <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded mt-2"><div className={`h-2 rounded ${bar}`} style={{ width: `${Math.min(100, status.pct * 100)}%` }} /></div>
    <button onClick={() => onDelete(status.categoryId)} className="text-red-600 text-sm mt-2 underline">Delete budget</button>
  </div>);
}
