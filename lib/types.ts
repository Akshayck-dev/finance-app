export type AccountType = 'cash' | 'bank' | 'wallet' | 'credit_card';
export type TxType = 'income' | 'expense' | 'transfer' | 'cc_repayment' | 'loan_payment' | 'refund' | 'loan_received';

export interface Account {
  id: string;
  user_id: string;
  type: AccountType;
  name: string;
  currency: string;
  opening_balance: number; // bank/cash/wallet: opening balance. credit_card: opening amount OWED.
  linked_bank_account_id: string | null;
  credit_limit: number | null;
  statement_day: number | null;
  due_day: number | null;
  archived: boolean;
  created_at?: string;
}
export interface Category {
  id: string;
  user_id: string | null;
  name: string;
  icon: string;
  color: string;
  kind: 'income' | 'expense';
  archived: boolean;
}
export interface Transaction {
  id: string;
  user_id: string;
  type: TxType;
  amount_original: number;
  currency: string;
  exchange_rate: number;
  amount_main: number; // frozen converted amount in main currency
  date: string; // YYYY-MM-DD
  account_id: string;
  to_account_id: string | null;
  category_id: string | null;
  loan_id: string | null;
  principal_amount: number | null;
  interest_amount: number | null;
  note: string | null;
  parent_transaction_id: string | null;
  recurring_id?: string | null; // set when generated from a recurring rule
  recurring_due_date?: string | null; // the due date this instance covers (idempotency key with recurring_id)
  bill_reminder_id?: string | null; // set when paid via a custom bill reminder
  created_at?: string;
  updated_at?: string;
}
export interface Loan {
  id: string;
  user_id: string;
  name: string;
  lender: string | null;
  original_amount: number;
  remaining_balance: number;
  interest_rate: number | null;
  monthly_emi: number | null;
  due_day: number | null;
  start_date: string | null;
  end_date: string | null;
  payment_account_id: string | null;
  status: 'active' | 'paid_off' | 'closed';
}
export interface Profile { id: string; main_currency: string; dark_mode: boolean; }
export type Frequency = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type RecurringTxType = 'income' | 'expense' | 'transfer' | 'cc_repayment' | 'loan_payment';
export interface RecurringTx {
  id: string; user_id: string; type: RecurringTxType;
  amount_original: number; currency: string; exchange_rate: number;
  account_id: string; to_account_id: string | null; category_id: string | null; loan_id: string | null;
  principal_amount: number | null; interest_amount: number | null;
  note: string | null; frequency: Frequency;
  next_date: string; // YYYY-MM-DD — next due date (anchor for monthly/yearly)
  start_date: string | null; end_date: string | null;
  last_generated_date: string | null; skipped_dates: string[];
  active: boolean; created_at?: string;
}
export interface Budget {
  id: string; user_id: string; category_id: string; month: string; // YYYY-MM
  limit_main: number;
}
export type BillType = 'expense' | 'cc_repayment' | 'loan_payment';
export type BillRepeat = 'monthly' | 'one_off';
export interface BillReminder {
  id: string; user_id: string; account_id: string | null;
  title: string; due_day: number; amount: number | null;
  amount_original: number | null; currency: string; exchange_rate: number;
  bill_type: BillType; category_id: string | null; loan_id: string | null; to_account_id: string | null;
  repeat_type: BillRepeat; one_off_date: string | null; note: string | null;
  snoozed_until: string | null; dismissed_dates: string[]; last_paid_date: string | null;
  active: boolean; created_at?: string;
}
export interface BillSnooze {
  id: string; user_id: string; source_kind: 'card' | 'loan' | 'custom';
  source_id: string; occurrence_date: string; snoozed_until: string | null; dismissed: boolean;
}
export const DEFAULT_CATEGORIES: { name: string; icon: string; color: string; kind: 'income' | 'expense' }[] = [
  { name: 'Groceries', icon: '🛒', color: '#22c55e', kind: 'expense' },
  { name: 'Dining', icon: '🍽️', color: '#f97316', kind: 'expense' },
  { name: 'Transport', icon: '🚌', color: '#3b82f6', kind: 'expense' },
  { name: 'Fuel', icon: '⛽', color: '#eab308', kind: 'expense' },
  { name: 'Rent', icon: '🏠', color: '#8b5cf6', kind: 'expense' },
  { name: 'Utilities', icon: '💡', color: '#facc15', kind: 'expense' },
  { name: 'Phone / Internet', icon: '📱', color: '#06b6d4', kind: 'expense' },
  { name: 'Shopping', icon: '🛍️', color: '#ec4899', kind: 'expense' },
  { name: 'Health', icon: '❤️', color: '#ef4444', kind: 'expense' },
  { name: 'Education', icon: '📚', color: '#6366f1', kind: 'expense' },
  { name: 'Entertainment', icon: '🎬', color: '#a855f7', kind: 'expense' },
  { name: 'Travel', icon: '✈️', color: '#14b8a6', kind: 'expense' },
  { name: 'Family', icon: '👪', color: '#f59e0b', kind: 'expense' },
  { name: 'Subscriptions', icon: '🔁', color: '#64748b', kind: 'expense' },
  { name: 'Fees', icon: '🧾', color: '#78716c', kind: 'expense' },
  { name: 'Other', icon: '•', color: '#94a3b8', kind: 'expense' },
  { name: 'Salary', icon: '💼', color: '#16a34a', kind: 'income' },
  { name: 'Other Income', icon: '💰', color: '#059669', kind: 'income' },
];
export const CURRENCY_SYMBOLS: Record<string, string> = { INR: '₹', USD: '$', EUR: '€', GBP: '£', AED: 'د.إ', SGD: 'S$', AUD: 'A$' };
export const SUPPORTED_CURRENCIES = [
  { code: 'INR', name: 'Indian Rupee' }, { code: 'USD', name: 'US Dollar' }, { code: 'EUR', name: 'Euro' },
  { code: 'GBP', name: 'British Pound' }, { code: 'AED', name: 'UAE Dirham' }, { code: 'SGD', name: 'Singapore Dollar' },
  { code: 'AUD', name: 'Australian Dollar' }, { code: 'CAD', name: 'Canadian Dollar' }, { code: 'JPY', name: 'Japanese Yen' },
  { code: 'CHF', name: 'Swiss Franc' }, { code: 'CNY', name: 'Chinese Yuan' }, { code: 'SAR', name: 'Saudi Riyal' },
];
export const CURRENCY_CODES = SUPPORTED_CURRENCIES.map((c) => c.code);
export function fmt(amount: number, currency = 'INR'): string {
  const sym = CURRENCY_SYMBOLS[currency] ?? currency + ' ';
  return sym + Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 0 });
}
