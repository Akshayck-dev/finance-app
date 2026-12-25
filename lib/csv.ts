import type { Account, Category, Loan, Transaction } from './types';
import { deriveBalances, deriveLoanStats } from './calculations';

// Pure CSV builders — used by the /api/export route and unit-tested here.
// amount_main is the frozen converted amount; the original amount + rate are
// always exported alongside it, so a CSV row can be re-checked later.

export function csvEscape(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export const TX_CSV_HEADERS = [
  'date', 'type', 'category', 'account', 'to_account', 'loan',
  'original_amount', 'currency', 'exchange_rate', 'amount_main', 'main_currency',
  'principal_amount', 'interest_amount', 'note',
];

export function buildTransactionsCsv(
  txs: Transaction[],
  accounts: Account[],
  categories: Category[],
  loans: Loan[],
  mainCurrency: string,
): string {
  const accName = (id: string | null) => accounts.find((a) => a.id === id)?.name ?? '';
  const catName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? '';
  const loanName = (id: string | null) => loans.find((l) => l.id === id)?.name ?? '';
  const rows = [...txs].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).map((t) => [
    t.date, t.type, catName(t.category_id), accName(t.account_id), accName(t.to_account_id),
    loanName(t.loan_id), t.amount_original, t.currency, t.exchange_rate, t.amount_main,
    mainCurrency, t.principal_amount ?? '', t.interest_amount ?? '', t.note ?? '',
  ].map(csvEscape).join(','));
  return [TX_CSV_HEADERS.join(','), ...rows].join('\n') + '\n';
}

export const ACCOUNT_CSV_HEADERS = [
  'name', 'type', 'currency', 'opening_balance', 'current_balance',
  'credit_limit', 'amount_owed', 'available_credit', 'statement_day', 'due_day', 'archived',
];

export function buildAccountsCsv(
  accounts: Account[],
  transactions: Transaction[],
): string {
  const balances = deriveBalances(accounts, transactions);
  const rows = accounts.map((a) => {
    const bal = balances.get(a.id) ?? Number(a.opening_balance || 0);
    const owed = a.type === 'credit_card' ? Math.max(0, bal) : '';
    const available = a.type === 'credit_card' && a.credit_limit !== null
      ? Math.max(0, Number(a.credit_limit) - Math.max(0, bal)) : '';
    return [
      a.name, a.type, a.currency, a.opening_balance,
      a.type === 'credit_card' ? '' : bal,
      a.credit_limit ?? '', owed, available,
      a.statement_day ?? '', a.due_day ?? '', a.archived ? 'yes' : 'no',
    ].map(csvEscape).join(',');
  });
  return [ACCOUNT_CSV_HEADERS.join(','), ...rows].join('\n') + '\n';
}

export { deriveLoanStats };
