import { describe, it, expect } from 'vitest';
import { buildAccountsCsv, buildTransactionsCsv, TX_CSV_HEADERS } from './csv';
import type { Account, Category, Loan, Transaction } from './types';

function acc(id: string, type: any, opening: number, currency = 'INR'): Account {
  return { id, user_id: 'u', type, name: id, currency, opening_balance: opening, linked_bank_account_id: null, credit_limit: type === 'credit_card' ? 50000 : null, statement_day: null, due_day: null, archived: false };
}
function tx(id: string, type: any, amountOriginal: number, account_id: string, extra: Partial<Transaction> = {}): Transaction {
  return {
    id, user_id: 'u', type, amount_original: amountOriginal, currency: extra.currency ?? 'INR',
    exchange_rate: extra.exchange_rate ?? 1, amount_main: extra.amount_main ?? amountOriginal,
    date: extra.date ?? '2026-12-25', account_id, to_account_id: extra.to_account_id ?? null,
    category_id: extra.category_id ?? null, loan_id: extra.loan_id ?? null,
    principal_amount: extra.principal_amount ?? null, interest_amount: extra.interest_amount ?? null,
    note: extra.note ?? null, parent_transaction_id: null,
  };
}
const cats: Category[] = [
  { id: 'c1', user_id: 'u', name: 'Groceries', icon: '🛒', color: '#22c55e', kind: 'expense', archived: false },
  { id: 'c2', user_id: 'u', name: 'Salary', icon: '💼', color: '#16a34a', kind: 'income', archived: false },
];
const loans: Loan[] = [{ id: 'loan1', user_id: 'u', name: 'Test Loan', lender: 'Test Bank', original_amount: 20000, remaining_balance: 18500, interest_rate: null, monthly_emi: 1500, due_day: null, start_date: null, end_date: null, payment_account_id: null, status: 'active' }];

describe('CSV export', () => {
  it('has the required headers and one row per transaction, with original + rate + frozen main amount', () => {
    const accounts = [acc('bank1', 'bank', 0), acc('cardA', 'credit_card', 0)];
    const txs = [
      tx('1', 'income', 10000, 'bank1', { category_id: 'c2', note: 'Salary' }),
      tx('2', 'expense', 10, 'bank1', { currency: 'USD', exchange_rate: 83, amount_main: 830, category_id: 'c1', note: 'Imported, "quoted" note' }),
      tx('3', 'loan_payment', 1500, 'bank1', { loan_id: 'loan1', principal_amount: 1200, interest_amount: 300, note: 'EMI' }),
    ];
    const csv = buildTransactionsCsv(txs, accounts, cats, loans, 'INR');
    const lines = csv.trim().split('\n');
    expect(lines[0]).toBe(TX_CSV_HEADERS.join(','));
    expect(lines).toHaveLength(4);
    expect(lines[1]).toContain('2026-12-25,income,Salary,bank1,,,10000,INR,1,10000,INR,,,Salary');
    // Multi-currency row keeps original $10, rate 83 and frozen ₹830.
    expect(lines[2]).toContain('10,USD,83,830,INR');
    // Quoted note is escaped, not breaking the row.
    expect(lines[2]).toContain('"Imported, ""quoted"" note"');
    // Loan row carries the loan name and the principal/interest split.
    expect(lines[3]).toContain('loan_payment,,bank1,,Test Loan,1500,INR,1,1500,INR,1200,300,EMI');
  });

  it('accounts CSV shows derived balances and card owed / available credit', () => {
    const accounts = [acc('bank1', 'bank', 0), acc('cardA', 'credit_card', 0)];
    const txs = [tx('1', 'income', 10000, 'bank1'), tx('2', 'expense', 1000, 'cardA')];
    const csv = buildAccountsCsv(accounts, txs);
    const lines = csv.trim().split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain('bank1,bank,INR,0,10000');
    expect(lines[2]).toContain('cardA,credit_card,INR,0,,50000,1000,49000');
  });
});
