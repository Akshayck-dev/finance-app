'use client';
import { useState } from 'react';
import type { Account, BillReminder, Category, Loan } from '../lib/types';
import { fmt } from '../lib/types';
import BillReminderForm from './BillReminderForm';
import { createClient } from '../lib/supabase/client';

export default function BillsClient({ billReminders, accounts, categories, loans, mainCurrency }: {
  billReminders: BillReminder[]; accounts: Account[]; categories: Category[]; loans: Loan[]; mainCurrency: string;
}) {
  const [editing, setEditing] = useState<BillReminder | null>(null);
  const [msg, setMsg] = useState('');
  async function toggleActive(b: BillReminder) {
    const s = createClient(); if (!s) return;
    await s.from('bill_reminders').update({ active: !b.active }).eq('id', b.id);
    window.location.reload();
  }
  async function remove(b: BillReminder) {
    if (!confirm(`Delete the "${b.title}" bill reminder? Past payments stay in your history.`)) return;
    const s = createClient(); if (!s) return;
    const { error } = await s.from('bill_reminders').delete().eq('id', b.id);
    if (error) setMsg(error.message); else window.location.reload();
  }
  if (billReminders.length === 0) return null;
  return (<div className="space-y-2">
    <h2 className="font-bold">Your bill reminders</h2>
    {editing && <BillReminderForm accounts={accounts} categories={categories} loans={loans} mainCurrency={mainCurrency} initial={editing} onDone={() => setEditing(null)} />}
    {billReminders.map((b) => (
      <div key={b.id} className="card">
        <div className="flex justify-between gap-2"><div><b>{b.title}</b>{!b.active && <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700">Paused</span>}
        <div className="text-sm text-slate-500">{b.repeat_type === 'one_off' ? `One-off · ${b.one_off_date}` : `Monthly · due day ${b.due_day}`} · {b.bill_type.replace('_', ' ')}{b.last_paid_date ? ` · last paid ${b.last_paid_date}` : ''}</div></div>
        <b>{fmt(b.amount_original ?? b.amount ?? 0, b.currency || mainCurrency)}</b></div>
        <div className="flex gap-2 mt-2">
          <button onClick={() => setEditing(b)} className="btn-ghost !w-auto px-3 py-2 text-sm">Edit</button>
          <button onClick={() => toggleActive(b)} className="btn-ghost !w-auto px-3 py-2 text-sm">{b.active ? 'Pause' : 'Resume'}</button>
          <button onClick={() => remove(b)} className="btn-ghost !w-auto px-3 py-2 text-sm text-red-600">Delete</button>
        </div>
      </div>
    ))}
    {msg && <p className="text-red-600 text-sm">{msg}</p>}
  </div>);
}
