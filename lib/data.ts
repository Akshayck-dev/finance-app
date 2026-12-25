import type { Account, BillReminder, BillSnooze, Budget, Category, Loan, Profile, RecurringTx, Transaction } from './types';
export async function loadAll() {
  const { supabase, user } = await (await import('./supabase/server')).getUser();
  const empty = { user: null, profile: null as Profile | null, accounts: [] as Account[], categories: [] as Category[], transactions: [] as Transaction[], loans: [] as Loan[], budgets: [] as Budget[], recurring: [] as RecurringTx[], billReminders: [] as BillReminder[], billSnoozes: [] as BillSnooze[] };
  if (!supabase || !user) return empty;
  const [p, a, c, t, l, b, r, br, bs] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).single(),
    supabase.from('accounts').select('*').eq('user_id', user.id).order('created_at'),
    supabase.from('categories').select('*').eq('user_id', user.id).order('name'),
    supabase.from('transactions').select('*').eq('user_id', user.id).order('date', { ascending: false }).limit(2000),
    supabase.from('loans').select('*').eq('user_id', user.id).order('created_at'),
    supabase.from('budgets').select('*').eq('user_id', user.id),
    supabase.from('recurring_transactions').select('*').eq('user_id', user.id).order('next_date'),
    supabase.from('bill_reminders').select('*').eq('user_id', user.id).order('due_day'),
    supabase.from('bill_snoozes').select('*').eq('user_id', user.id),
  ]);
  return {
    user, profile: (p.data as Profile | null) ?? { id: user.id, main_currency: 'INR', dark_mode: false },
    accounts: (a.data ?? []) as Account[], categories: (c.data ?? []) as Category[],
    transactions: (t.data ?? []) as Transaction[], loans: (l.data ?? []) as Loan[],
    budgets: (b.data ?? []) as Budget[], recurring: (r.data ?? []) as RecurringTx[],
    billReminders: (br.data ?? []) as BillReminder[], billSnoozes: (bs.data ?? []) as BillSnooze[],
  };
}
