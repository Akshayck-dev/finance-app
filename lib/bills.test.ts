import { describe, it, expect } from 'vitest';
import { buildBillInstances, daysUntil } from './bills';
import type { Account, BillReminder, BillSnooze, Loan, Transaction } from './types';

function acc(id: string, type: any, opening: number, extra: Partial<Account> = {}): Account {
  return { id, user_id: 'u', type, name: id, currency: 'INR', opening_balance: opening, linked_bank_account_id: null, credit_limit: type === 'credit_card' ? 50000 : null, statement_day: null, due_day: extra.due_day ?? null, archived: false, ...extra };
}
function tx(id: string, type: any, amount: number, account_id: string, extra: Partial<Transaction> = {}): Transaction {
  return { id, user_id: 'u', type, amount_original: amount, currency: 'INR', exchange_rate: 1, amount_main: amount, date: '2026-12-25', account_id, to_account_id: extra.to_account_id ?? null, category_id: extra.category_id ?? null, loan_id: extra.loan_id ?? null, principal_amount: extra.principal_amount ?? null, interest_amount: extra.interest_amount ?? null, note: null, parent_transaction_id: null, recurring_id: null, recurring_due_date: null, bill_reminder_id: extra.bill_reminder_id ?? null };
}
function bill(over: Partial<BillReminder> = {}): BillReminder {
  return {
    id: 'b1', user_id: 'u', account_id: 'bank1', title: 'Rent', due_day: 28, amount: 5000,
    amount_original: 5000, currency: 'INR', exchange_rate: 1, bill_type: 'expense', category_id: 'rent',
    loan_id: null, to_account_id: null, repeat_type: 'monthly', one_off_date: null, note: null,
    snoozed_until: null, dismissed_dates: [], last_paid_date: null, active: true, ...over,
  };
}
const base = { loans: [] as Loan[], billReminders: [] as BillReminder[], snoozes: [] as BillSnooze[], transactions: [] as Transaction[], mainCurrency: 'INR' };

describe('Phase 3 — bills', () => {
  it('a card bill due in 3 days shows as upcoming (due_soon), and marking it paid clears it', () => {
    const accounts = [acc('bank1', 'bank', 0), acc('cardA', 'credit_card', 1000, { due_day: 28 })];
    const balances = new Map([['cardA', 1000], ['bank1', 0]]);
    const list = buildBillInstances({ ...base, accounts, balances, today: '2026-12-25' });
    const cardBill = list.find((b) => b.sourceKind === 'card' && b.dueDate === '2026-12-28');
    expect(cardBill).toBeDefined();
    expect(cardBill!.dueDate).toBe('2026-12-28');
    expect(daysUntil(cardBill!.dueDate, '2026-12-25')).toBe(3);
    expect(cardBill!.status).toBe('due_soon');
    // After a cc_repayment to the card in December, the December bill is gone
    // (the unpaid November occurrence correctly stays listed as overdue).
    const paid = buildBillInstances({ ...base, accounts, balances, today: '2026-12-25', transactions: [tx('p1', 'cc_repayment', 1000, 'bank1', { to_account_id: 'cardA' })] });
    expect(paid.find((b) => b.sourceKind === 'card' && b.dueDate === '2026-12-28')).toBeUndefined();
    expect(paid.find((b) => b.sourceKind === 'card' && b.dueDate === '2026-11-28')?.status).toBe('overdue');
  });
  it('a custom monthly bill shows up, and paying it (linked transaction) clears this month only', () => {
    const accounts = [acc('bank1', 'bank', 0)];
    const balances = new Map([['bank1', 0]]);
    const list = buildBillInstances({ ...base, accounts, balances, today: '2026-12-25', billReminders: [bill()] });
    expect(list.find((b) => b.sourceKind === 'custom' && b.dueDate === '2026-12-28')).toBeDefined();
    const paid = buildBillInstances({ ...base, accounts, balances, today: '2026-12-25', billReminders: [bill()], transactions: [tx('p1', 'expense', 5000, 'bank1', { bill_reminder_id: 'b1', category_id: 'rent' })] });
    expect(paid.find((b) => b.sourceKind === 'custom' && b.dueDate === '2026-12-28')).toBeUndefined();
  });
  it('snoozing moves the due date, dismissing hides that occurrence only', () => {
    const accounts = [acc('bank1', 'bank', 0)];
    const balances = new Map([['bank1', 0]]);
    const snoozed: BillSnooze[] = [{ id: 's1', user_id: 'u', source_kind: 'custom', source_id: 'b1', occurrence_date: '2026-12-28', snoozed_until: '2027-01-04', dismissed: false }];
    const list = buildBillInstances({ ...base, accounts, balances, today: '2026-12-25', billReminders: [bill()], snoozes: snoozed });
    const inst = list.find((b) => b.sourceKind === 'custom' && b.status === 'snoozed');
    expect(inst).toBeDefined();
    expect(inst?.dueDate).toBe('2027-01-04');
    const dismissed: BillSnooze[] = [{ id: 's1', user_id: 'u', source_kind: 'custom', source_id: 'b1', occurrence_date: '2026-12-28', snoozed_until: null, dismissed: true }];
    const gone = buildBillInstances({ ...base, accounts, balances, today: '2026-12-25', billReminders: [bill()], snoozes: dismissed });
    expect(gone.find((b) => b.sourceKind === 'custom' && b.dueDate === '2026-12-28')).toBeUndefined();
  });
  it('an overdue loan EMI shows as overdue and is cleared by a loan_payment in that month', () => {
    const accounts = [acc('bank1', 'bank', 0)];
    const balances = new Map([['bank1', 0]]);
    const loan: Loan = { id: 'loan1', user_id: 'u', name: 'Test Loan', lender: null, original_amount: 20000, remaining_balance: 18500, interest_rate: null, monthly_emi: 1500, due_day: 5, start_date: null, end_date: null, payment_account_id: 'bank1', status: 'active' };
    const list = buildBillInstances({ ...base, accounts, balances, today: '2026-12-25', loans: [loan] });
    const emi = list.find((b) => b.sourceKind === 'loan');
    expect(emi?.dueDate).toBe('2026-12-05');
    expect(emi?.status).toBe('overdue');
    const paid = buildBillInstances({ ...base, accounts, balances, today: '2026-12-25', loans: [loan], transactions: [tx('p1', 'loan_payment', 1500, 'bank1', { loan_id: 'loan1', principal_amount: 1500, date: '2026-12-05' } as any)] });
    expect(paid.find((b) => b.sourceKind === 'loan' && b.dueDate === '2026-12-05')).toBeUndefined();
  });
});
