import type { Account, BillReminder, BillSnooze, Budget, Category, Loan, Profile, RecurringTx, Transaction } from './types';

// Tables a page can ask for. `profile` is the single-row profiles lookup;
// `user` (the auth user from getUser) is always returned and is not a table.
export type TableName =
  | 'profile' | 'accounts' | 'categories' | 'transactions' | 'loans'
  | 'budgets' | 'recurring' | 'billReminders' | 'billSnoozes';

export type LoadData = {
  user: any;
  profile: Profile | null;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  loans: Loan[];
  budgets: Budget[];
  recurring: RecurringTx[];
  billReminders: BillReminder[];
  billSnoozes: BillSnooze[];
};

// List pages show at most the latest 500 transactions. The CSV export route
// fetches its own date range (app/api/export/route.ts) and is unaffected.
// Note: balances and monthly totals are derived from the fetched window, so
// a user with more than 500 lifetime transactions would lose the oldest rows
// from those derivations; raise TX_LIMIT if that ever becomes real.
export const TX_LIMIT = 500;

const ALL_TABLES: TableName[] = [
  'profile', 'accounts', 'categories', 'transactions', 'loans',
  'budgets', 'recurring', 'billReminders', 'billSnoozes',
];

function emptyData(): LoadData {
  return {
    user: null, profile: null, accounts: [], categories: [], transactions: [],
    loans: [], budgets: [], recurring: [], billReminders: [], billSnoozes: [],
  };
}

// Lean loader: fetch ONLY the tables the calling page actually uses.
// Pages that need everything can call loadAll() (same shape, same defaults).
// Unrequested tables come back as empty arrays / null profile, so callers
// that destructure the full shape keep working.
export async function loadTables(
  options: { tables?: TableName[]; txLimit?: number } = {},
): Promise<LoadData> {
  const { supabase, user } = await (await import('./supabase/server')).getUser();
  const empty = emptyData();
  if (!supabase || !user) return empty;
  const wanted = new Set(options.tables ?? ALL_TABLES);
  const txLimit = options.txLimit ?? TX_LIMIT;
  const tasks: PromiseLike<any>[] = [];
  const keys: TableName[] = [];
  const add = (key: TableName, q: PromiseLike<any>) => { keys.push(key); tasks.push(q); };
  if (wanted.has('profile')) add('profile', supabase.from('profiles').select('*').eq('id', user.id).single());
  if (wanted.has('accounts')) add('accounts', supabase.from('accounts').select('*').eq('user_id', user.id).order('created_at'));
  if (wanted.has('categories')) add('categories', supabase.from('categories').select('*').eq('user_id', user.id).order('name'));
  if (wanted.has('transactions')) add('transactions', supabase.from('transactions').select('*').eq('user_id', user.id).order('date', { ascending: false }).limit(txLimit));
  if (wanted.has('loans')) add('loans', supabase.from('loans').select('*').eq('user_id', user.id).order('created_at'));
  if (wanted.has('budgets')) add('budgets', supabase.from('budgets').select('*').eq('user_id', user.id));
  if (wanted.has('recurring')) add('recurring', supabase.from('recurring_transactions').select('*').eq('user_id', user.id).order('next_date'));
  if (wanted.has('billReminders')) add('billReminders', supabase.from('bill_reminders').select('*').eq('user_id', user.id).order('due_day'));
  if (wanted.has('billSnoozes')) add('billSnoozes', supabase.from('bill_snoozes').select('*').eq('user_id', user.id));
  const results = await Promise.all(tasks);
  const out: LoadData = { ...empty, user };
  for (let i = 0; i < keys.length; i++) {
    const data = results[i]?.data;
    switch (keys[i]) {
      case 'profile': out.profile = (data as Profile | null) ?? { id: user.id, main_currency: 'INR', dark_mode: false }; break;
      case 'accounts': out.accounts = (data ?? []) as Account[]; break;
      case 'categories': out.categories = (data ?? []) as Category[]; break;
      case 'transactions': out.transactions = (data ?? []) as Transaction[]; break;
      case 'loans': out.loans = (data ?? []) as Loan[]; break;
      case 'budgets': out.budgets = (data ?? []) as Budget[]; break;
      case 'recurring': out.recurring = (data ?? []) as RecurringTx[]; break;
      case 'billReminders': out.billReminders = (data ?? []) as BillReminder[]; break;
      case 'billSnoozes': out.billSnoozes = (data ?? []) as BillSnooze[]; break;
    }
  }
  return out;
}

// Full load (all 9 tables) with the 500-row transactions cap. Kept for any
// page that genuinely needs everything; prefer loadTables() per page.
export async function loadAll(): Promise<LoadData> {
  return loadTables();
}
