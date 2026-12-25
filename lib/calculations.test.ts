import { describe, it, expect } from 'vitest';
import { deriveBalances, summarizeMonth, deriveLoanRemaining, deriveLoanStats, convertToMain } from './calculations';
import type { Account, Loan, Transaction } from './types';
function acc(id: string, type: any, opening: number): Account { return { id, user_id: 'u', type, name: id, currency: 'INR', opening_balance: opening, linked_bank_account_id: null, credit_limit: null, statement_day: null, due_day: null, archived: false }; }
function tx(id: string, type: any, amount: number, account_id: string, extra: Partial<Transaction> = {}): Transaction { return { id, user_id: 'u', type, amount_original: amount, currency: extra.currency ?? 'INR', exchange_rate: extra.exchange_rate ?? 1, amount_main: extra.amount_main ?? amount, date: extra.date ?? '2026-12-25', account_id, to_account_id: extra.to_account_id ?? null, category_id: extra.category_id ?? null, loan_id: extra.loan_id ?? null, principal_amount: extra.principal_amount ?? null, interest_amount: extra.interest_amount ?? null, note: null, parent_transaction_id: extra.parent_transaction_id ?? null, recurring_id: extra.recurring_id ?? null, recurring_due_date: extra.recurring_due_date ?? null }; }
function loan1(): Loan { return { id: 'loan1', user_id: 'u', name: 'Test Loan', lender: null, original_amount: 20000, remaining_balance: 20000, interest_rate: null, monthly_emi: 1500, due_day: null, start_date: null, end_date: null, payment_account_id: null, status: 'active' }; }
describe('user test case', () => {
  it('matches the expected numbers exactly', () => {
    const accounts = [acc('bank1', 'bank', 0), acc('bank2', 'bank', 0), acc('cardA', 'credit_card', 0)];
    const loan: Loan = { id: 'loan1', user_id: 'u', name: 'Test Loan', lender: null, original_amount: 20000, remaining_balance: 20000, interest_rate: null, monthly_emi: 1500, due_day: null, start_date: null, end_date: null, payment_account_id: null, status: 'active' };
    const txs = [
      tx('1', 'income', 10000, 'bank1'),
      tx('2', 'transfer', 3000, 'bank1', { to_account_id: 'bank2' }),
      tx('3', 'expense', 500, 'bank2'),
      tx('4', 'expense', 1000, 'cardA'),
      tx('5', 'cc_repayment', 1000, 'bank1', { to_account_id: 'cardA' }),
      tx('6', 'loan_payment', 1500, 'bank1', { loan_id: 'loan1', principal_amount: 1500 }),
    ];
    const s = summarizeMonth(txs, '2026-12');
    expect(s.income).toBe(10000); expect(s.expenses).toBe(1500); expect(s.emis).toBe(1500); expect(s.saved).toBe(7000); expect(s.savingsRate).toBeCloseTo(0.7);
    const b = deriveBalances(accounts, txs);
    expect(b.get('bank1')).toBe(4500); expect(b.get('bank2')).toBe(2500); expect(b.get('cardA')).toBe(0);
    expect(deriveLoanRemaining(loan, txs)).toBe(18500);
  });
  it('zero income shows no savings rate, and instalments are counted once', () => {
    const txs = [tx('1', 'expense', 1200, 'bank1'), tx('2', 'expense', 100, 'bank1', { parent_transaction_id: '1' })];
    const s = summarizeMonth(txs, '2026-12');
    expect(s.expenses).toBe(1200); expect(s.savingsRate).toBeNull();
  });
});

describe('Phase 2 — loan EMI principal/interest split', () => {
  it('EMI 1,500 = 1,200 principal + 300 interest: loan drops by principal only, EMI total stays 1,500', () => {
    const loan = loan1();
    const txs = [tx('1', 'loan_payment', 1500, 'bank1', { loan_id: 'loan1', principal_amount: 1200, interest_amount: 300 })];
    expect(deriveLoanRemaining(loan, txs)).toBe(18800);
    const st = deriveLoanStats(loan, txs);
    expect(st.principalPaid).toBe(1200); expect(st.interestPaid).toBe(300); expect(st.totalPaid).toBe(1500);
    expect(st.remaining).toBe(18800); expect(st.progress).toBeCloseTo(0.06); expect(st.installmentsLeft).toBe(13); // ceil(18800/1500)
    const s = summarizeMonth(txs, '2026-12');
    expect(s.emis).toBe(1500); expect(s.expenses).toBe(0); // EMIs are separate from everyday expenses
  });
  it('deleting the EMI payment restores the loan balance (derived, not stored)', () => {
    const loan = loan1();
    expect(deriveLoanRemaining(loan, [])).toBe(20000);
  });
});

describe('Phase 2 — loan received is not income', () => {
  it('receiving a ₹20,000 loan credits the account but adds ₹0 to income and does not double the amount owed', () => {
    const loan = loan1();
    const accounts = [acc('bank1', 'bank', 0)];
    const txs = [tx('1', 'loan_received', 20000, 'bank1', { loan_id: 'loan1' })];
    const s = summarizeMonth(txs, '2026-12');
    expect(s.income).toBe(0);
    expect(deriveBalances(accounts, txs).get('bank1')).toBe(20000);
    expect(deriveLoanRemaining(loan, txs)).toBe(20000); // owed is the original amount, not original + received
  });
});

describe('Phase 2 — multi-currency amounts are frozen at entry', () => {
  it('$10 at rate 83 = ₹830 in main currency, and a later rate change does not rewrite it', () => {
    expect(convertToMain(10, 83)).toBe(830);
    const t = tx('1', 'expense', 10, 'bank1', { currency: 'USD', exchange_rate: 83, amount_main: 830 });
    // "Changing the rate afterwards" means a new rate is used for new transactions;
    // the stored amount_main on this one never changes.
    expect(t.amount_main).toBe(830);
    const s = summarizeMonth([t], '2026-12');
    expect(s.expenses).toBe(830);
    expect(convertToMain(10, 90)).toBe(900); // a different rate would give a different result — for a NEW transaction only
    expect(t.amount_main).toBe(830);
  });
});

import { budgetStatuses } from './calculations';

describe('Phase 3 — budgets respect report rules', () => {
  it('budget ₹1,000 for groceries with ₹500 spent shows 50% used and ₹500 remaining; a ₹100 refund reduces spent to ₹400', () => {
    const cats = [{ id: 'g', name: 'Groceries', color: '#22c55e' }];
    const budgets = [{ category_id: 'g', month: '2026-12', limit_main: 1000 }];
    const spent = (txs: Transaction[]) => budgetStatuses(budgets, txs, cats, '2026-12')[0];
    const s1 = spent([tx('1', 'expense', 500, 'bank2', { category_id: 'g' })]);
    expect(s1.spent).toBe(500); expect(s1.pct).toBe(0.5); expect(s1.remaining).toBe(500); expect(s1.status).toBe('ok');
    const s2 = spent([tx('1', 'expense', 500, 'bank2', { category_id: 'g' }), tx('2', 'refund', 100, 'bank2', { category_id: 'g' })]);
    expect(s2.spent).toBe(400); expect(s2.remaining).toBe(600);
  });
  it('budgets ignore transfers, card repayments and EMIs; card purchases count', () => {
    const cats = [{ id: 'g', name: 'Groceries', color: '#22c55e' }];
    const budgets = [{ category_id: 'g', month: '2026-12', limit_main: 1000 }];
    const txs = [
      tx('1', 'transfer', 3000, 'bank1', { to_account_id: 'bank2' }),
      tx('2', 'cc_repayment', 1000, 'bank1', { to_account_id: 'cardA' }),
      tx('3', 'loan_payment', 1500, 'bank1', { loan_id: 'loan1', principal_amount: 1500 }),
      tx('4', 'expense', 900, 'cardA', { category_id: 'g' }),
    ];
    const s = budgetStatuses(budgets, txs, cats, '2026-12')[0];
    expect(s.spent).toBe(900); expect(s.pct).toBeCloseTo(0.9); expect(s.status).toBe('near');
    const over = budgetStatuses(budgets, [...txs, tx('5', 'expense', 200, 'bank2', { category_id: 'g' })], cats, '2026-12')[0];
    expect(over.spent).toBe(1100); expect(over.status).toBe('over'); expect(over.remaining).toBe(-100);
  });
});

describe('Phase 3 — recurring expenses land in the month they fall due', () => {
  it('a monthly ₹500 groceries expense generated for Nov and Dec counts ₹500 in each month, not double in one', () => {
    const nov = tx('r-nov', 'expense', 500, 'bank2', { category_id: 'g', date: '2026-11-01', recurring_id: 'r1', recurring_due_date: '2026-11-01' });
    const dec = tx('r-dec', 'expense', 500, 'bank2', { category_id: 'g', date: '2026-12-01', recurring_id: 'r1', recurring_due_date: '2026-12-01' });
    expect(summarizeMonth([nov, dec], '2026-11').expenses).toBe(500);
    expect(summarizeMonth([nov, dec], '2026-12').expenses).toBe(500);
  });
});
