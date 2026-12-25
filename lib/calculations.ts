import type { Account, AccountType, Loan, Transaction } from './types';

/**
 * SINGLE SOURCE OF TRUTH for all money math.
 * Balances are DERIVED from opening_balance + transactions — never hand-edited.
 * amount_main is frozen at entry (original × exchange_rate); rate changes never rewrite history.
 */

// --- Per-transaction effects on the source account (bank/cash/wallet) ---
// income: +amount | expense: -amount | transfer out: -amount | cc_repayment out: -amount
// loan_payment: -amount | refund: +amount (money back) | loan_received: +amount
export function sourceAccountDelta(tx: Transaction): number {
  switch (tx.type) {
    case 'income': return tx.amount_main;
    case 'expense': return -tx.amount_main;
    case 'transfer': return -tx.amount_main;
    case 'cc_repayment': return -tx.amount_main;
    case 'loan_payment': return -tx.amount_main;
    case 'refund': return tx.amount_main;
    case 'loan_received': return tx.amount_main;
    default: return 0;
  }
}
export function destinationAccountDelta(tx: Transaction): number {
  if (tx.type === 'transfer') return tx.amount_main;
  return 0;
}
// Credit-card owed: purchase (expense on a card) increases owed; repayment/refund decrease it.
export function cardOwedDelta(tx: Transaction, accountType: AccountType): number {
  if (accountType !== 'credit_card') return 0;
  if (tx.type === 'expense') return tx.amount_main;
  if (tx.type === 'cc_repayment') return -tx.amount_main;
  if (tx.type === 'refund') return -tx.amount_main;
  return 0;
}

export function deriveBalances(accounts: Account[], transactions: Transaction[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const a of accounts) out.set(a.id, Number(a.opening_balance || 0));
  for (const tx of transactions) {
    const src = accounts.find((a) => a.id === tx.account_id);
    if (!src) continue;
    // Debit card shares its bank account's balance: transactions on a debit card
    // are recorded against the linked bank account in the UI, so no special case here.
    if (src.type === 'credit_card') {
      out.set(src.id, (out.get(src.id) ?? 0) + cardOwedDelta(tx, 'credit_card'));
    } else {
      out.set(src.id, (out.get(src.id) ?? 0) + sourceAccountDelta(tx));
    }
    if (tx.to_account_id) {
      const dst = accounts.find((a) => a.id === tx.to_account_id);
      if (dst && dst.type === 'credit_card' && tx.type === 'cc_repayment') {
        // Repayment lands on the card: amount owed goes DOWN.
        out.set(dst.id, (out.get(dst.id) ?? 0) - tx.amount_main);
      } else if (dst && dst.type !== 'credit_card') {
        out.set(dst.id, (out.get(dst.id) ?? 0) + destinationAccountDelta(tx));
      }
    }
  }
  return out;
}
export function accountBalance(account: Account, transactions: Transaction[]): number {
  return deriveBalances([account], transactions).get(account.id) ?? Number(account.opening_balance || 0);
}
// Loan remaining: original amount − principal paid. Interest does NOT reduce principal.
// A loan_received transaction is the cash receipt of the loan itself (it credits the
// receiving account) — it does NOT increase what is owed. A later top-up is done by
// editing the loan's original amount. This keeps "received" from double-counting.
export function deriveLoanRemaining(loan: Loan, transactions: Transaction[]): number {
  const principalPaid = transactions
    .filter((t) => t.loan_id === loan.id && t.type === 'loan_payment')
    .reduce((s, t) => s + Number(t.principal_amount ?? t.amount_main), 0);
  return Number(loan.original_amount) - principalPaid;
}
export interface LoanStats {
  principalPaid: number; interestPaid: number; totalPaid: number;
  remaining: number; paidSoFar: number; progress: number; // 0..1 (or >1 if overpaid)
  installmentsLeft: number | null; emi: number;
}
export function deriveLoanStats(loan: Loan, transactions: Transaction[]): LoanStats {
  const payments = transactions.filter((t) => t.loan_id === loan.id && t.type === 'loan_payment');
  const principalPaid = payments.reduce((s, t) => s + Number(t.principal_amount ?? t.amount_main), 0);
  const interestPaid = payments.reduce((s, t) => s + Number(t.interest_amount ?? 0), 0);
  const remaining = deriveLoanRemaining(loan, transactions);
  const emi = Number(loan.monthly_emi ?? 0);
  return {
    principalPaid, interestPaid, totalPaid: principalPaid + interestPaid, remaining,
    paidSoFar: principalPaid,
    progress: Number(loan.original_amount) > 0 ? principalPaid / Number(loan.original_amount) : 0,
    installmentsLeft: emi > 0 && remaining > 0 ? Math.ceil(remaining / emi) : remaining <= 0 ? 0 : null,
    emi,
  };
}
export function totalOwedOnCards(accounts: Account[], transactions: Transaction[]): number {
  return accounts.filter((a) => a.type === 'credit_card' && !a.archived)
    .reduce((s, a) => s + Math.max(0, deriveBalances(accounts, transactions).get(a.id) ?? 0), 0);
}
export function monthKey(dateStr: string): string { return dateStr.slice(0, 7); } // YYYY-MM

export interface MonthSummary {
  income: number; expenses: number; emis: number; saved: number; savingsRate: number | null;
}
export function summarizeMonth(transactions: Transaction[], month: string): MonthSummary {
  const inMonth = transactions.filter((t) => monthKey(t.date) === month);
  // Instalments: a transaction with parent_transaction_id is an instalment — never counted again.
  const counted = inMonth.filter((t) => !t.parent_transaction_id);
  const income = counted.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount_main, 0);
  const expenseGross = counted.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount_main, 0);
  const refunds = counted.filter((t) => t.type === 'refund').reduce((s, t) => s + t.amount_main, 0);
  const expenses = expenseGross - refunds;
  const emis = counted.filter((t) => t.type === 'loan_payment').reduce((s, t) => s + t.amount_main, 0);
  const saved = income - expenses - emis;
  return { income, expenses, emis, saved, savingsRate: income > 0 ? saved / income : null };
}
export function byCategory(transactions: Transaction[], month: string, categories: { id: string; name: string; color: string }[]) {
  const map = new Map<string, number>();
  for (const t of transactions.filter((t) => monthKey(t.date) === month && !t.parent_transaction_id)) {
    if (t.type === 'expense') map.set(t.category_id ?? 'other', (map.get(t.category_id ?? 'other') ?? 0) + t.amount_main);
    if (t.type === 'refund') map.set(t.category_id ?? 'other', (map.get(t.category_id ?? 'other') ?? 0) - t.amount_main);
  }
  return [...map.entries()].map(([id, total]) => {
    const c = categories.find((x) => x.id === id);
    return { categoryId: id, name: c?.name ?? 'Other', color: c?.color ?? '#94a3b8', total };
  }).filter((r) => r.total !== 0).sort((a, b) => b.total - a.total);
}
export function byAccount(transactions: Transaction[], month: string, accounts: Account[]) {
  return accounts.map((a) => {
    const txs = transactions.filter((t) => monthKey(t.date) === month && (t.account_id === a.id || t.to_account_id === a.id));
    const inn = txs.reduce((s, t) => s + (t.account_id === a.id ? Math.max(0, sourceAccountDelta(t)) : 0) + (t.to_account_id === a.id ? destinationAccountDelta(t) : 0), 0);
    const out = txs.reduce((s, t) => s + (t.account_id === a.id ? Math.max(0, -sourceAccountDelta(t)) : 0), 0);
    return { accountId: a.id, name: a.name, type: a.type, in: inn, out };
  });
}
export function convertToMain(amountOriginal: number, exchangeRate: number): number {
  return Math.round(amountOriginal * exchangeRate * 100) / 100;
}

// --- Budgets (Phase 3) ---
// Spent per category in a month uses the same rules as reports: card purchases
// count, transfers / repayments do not, refunds reduce spending, loan/EMI
// payments are separate and do NOT count toward everyday category budgets.
export interface BudgetStatus {
  categoryId: string; name: string; color: string;
  limit: number; spent: number; remaining: number; pct: number; // spent / limit
  status: 'ok' | 'near' | 'over'; // near = 80%+ used
}
export function budgetStatuses(
  budgets: { category_id: string; month: string; limit_main: number }[],
  transactions: Transaction[],
  categories: { id: string; name: string; color: string }[],
  month: string,
): BudgetStatus[] {
  const spentByCat = new Map<string, number>();
  for (const r of byCategory(transactions, month, categories)) spentByCat.set(r.categoryId, r.total);
  return budgets
    .filter((b) => b.month === month)
    .map((b) => {
      const c = categories.find((x) => x.id === b.category_id);
      const spent = Math.max(0, spentByCat.get(b.category_id) ?? 0);
      const limit = Number(b.limit_main);
      const pct = limit > 0 ? spent / limit : 0;
      return {
        categoryId: b.category_id, name: c?.name ?? 'Other', color: c?.color ?? '#94a3b8',
        limit, spent, remaining: limit - spent, pct,
        status: (pct >= 1 ? 'over' : pct >= 0.8 ? 'near' : 'ok') as BudgetStatus['status'],
      };
    })
    .sort((a, b) => b.pct - a.pct);
}
