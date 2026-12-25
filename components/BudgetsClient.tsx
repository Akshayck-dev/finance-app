'use client';
import { budgetStatuses } from '../lib/calculations';
import type { Budget, Category, Transaction } from '../lib/types';
import { fmt } from '../lib/types';
import BudgetForm, { BudgetRow } from './BudgetForm';
import { createClient } from '../lib/supabase/client';

export default function BudgetsClient({ budgets, transactions, categories, month, mainCurrency }: { budgets: Budget[]; transactions: Transaction[]; categories: Category[]; month: string; mainCurrency: string }) {
  const statuses = budgetStatuses(budgets, transactions, categories, month);
  const totalLimit = statuses.reduce((s, x) => s + x.limit, 0);
  const totalSpent = statuses.reduce((s, x) => s + x.spent, 0);
  async function deleteBudget(categoryId: string) {
    if (!confirm('Delete this month’s budget for this category? Past spending stays in Reports.')) return;
    const s = createClient(); if (!s) return;
    await s.from('budgets').delete().eq('category_id', categoryId).eq('month', month);
    window.location.reload();
  }
  return (<div className="space-y-4">
    {statuses.length > 0 && (<div className="card grid grid-cols-2 gap-3 text-center">
      <div><div className="font-bold text-xl">{fmt(totalSpent, mainCurrency)}</div><div className="text-slate-500 text-sm">Budgeted spending</div></div>
      <div><div className="font-bold text-xl">{fmt(totalLimit, mainCurrency)}</div><div className="text-slate-500 text-sm">Total budget</div></div>
    </div>)}
    <BudgetForm categories={categories} budgets={budgets} month={month} />
    {statuses.length === 0 && <div className="card text-slate-500 text-center py-8">No budgets for this month yet. Set one above — for example, Groceries ₹1,000.</div>}
    {statuses.map((st) => (<BudgetRow key={st.categoryId} status={st} onDelete={deleteBudget} />))}
  </div>);
}
