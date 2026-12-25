import type { Account, BillReminder, BillSnooze, Loan, Transaction } from './types';
import { parseISODate, toISODate } from './recurring';

// Bills — pure, testable builder.
// Sources: credit-card due dates (from accounts), loan EMI due dates (from
// loans), and custom bill reminders. An instance is "paid" when a matching
// transaction exists in the same month (cc_repayment to that card,
// loan_payment for that loan, or a transaction linked by bill_reminder_id).
// Snoozing/dismissing one occurrence never deletes the recurring bill:
// it is recorded in bill_snoozes keyed by (source, occurrence date).

export type BillSourceKind = 'card' | 'loan' | 'custom';
export type BillStatus = 'overdue' | 'due_soon' | 'upcoming' | 'snoozed';
export interface BillInstance {
  key: string; sourceKind: BillSourceKind; sourceId: string;
  title: string; amount: number; currency: string;
  dueDate: string; type: 'expense' | 'cc_repayment' | 'loan_payment';
  status: BillStatus; snoozedUntil: string | null;
  accountId: string | null; toAccountId: string | null; loanId: string | null;
  billReminderId: string | null; categoryId: string | null;
  principalAmount: number | null; interestAmount: number | null;
}

function occurrenceForDay(year: number, month: number, day: number): string {
  const dim = new Date(year, month + 1, 0).getDate();
  return toISODate(new Date(year, month, Math.min(day, dim)));
}
function addMonths(d: Date, n: number): Date { return new Date(d.getFullYear(), d.getMonth() + n, 1); }

export function buildBillInstances(input: {
  accounts: Account[]; loans: Loan[]; billReminders: BillReminder[];
  snoozes: BillSnooze[]; transactions: Transaction[]; balances: Map<string, number>;
  today: string; mainCurrency: string;
}): BillInstance[] {
  const { accounts, loans, billReminders, snoozes, transactions, balances, today, mainCurrency } = input;
  const todayD = parseISODate(today);
  const snoozeMap = new Map<string, BillSnooze>();
  for (const s of snoozes) snoozeMap.set(`${s.source_kind}:${s.source_id}:${s.occurrence_date}`, s);
  const out: BillInstance[] = [];

  function consider(inst: BillInstance, occurrenceDate: string) {
    // Window: overdue up to 31 days back, upcoming up to 45 days ahead.
    const lo = new Date(todayD); lo.setDate(lo.getDate() - 31);
    const hi = new Date(todayD); hi.setDate(hi.getDate() + 45);
    const dueD = parseISODate(inst.dueDate);
    if (dueD < lo || dueD > hi) return;
    const snooze = snoozeMap.get(`${inst.sourceKind}:${inst.sourceId}:${occurrenceDate}`);
    if (snooze?.dismissed) return;
    if (snooze?.snoozed_until) {
      if (snooze.snoozed_until > today) { inst.status = 'snoozed'; inst.snoozedUntil = snooze.snoozed_until; inst.dueDate = snooze.snoozed_until; out.push(inst); return; }
      // snooze expired — show the original (possibly overdue) instance
    }
    inst.status = inst.dueDate < today ? 'overdue' : inst.dueDate <= toISODate(new Date(todayD.getFullYear(), todayD.getMonth(), todayD.getDate() + 7)) ? 'due_soon' : 'upcoming';
    out.push(inst);
  }
  const paidInMonth = (month: string, pred: (t: Transaction) => boolean) =>
    transactions.some((t) => t.date.slice(0, 7) === month && pred(t));

  // Credit cards: amount owed, due on due_day each month.
  for (const a of accounts.filter((x) => x.type === 'credit_card' && !x.archived && x.due_day)) {
    const owed = Math.max(0, balances.get(a.id) ?? 0);
    if (owed <= 0) continue;
    for (const off of [-1, 0, 1]) {
      const m = addMonths(todayD, off);
      const occ = occurrenceForDay(m.getFullYear(), m.getMonth(), a.due_day!);
      const month = occ.slice(0, 7);
      if (paidInMonth(month, (t) => t.type === 'cc_repayment' && t.to_account_id === a.id)) continue;
      consider({
        key: `card:${a.id}:${occ}`, sourceKind: 'card', sourceId: a.id,
        title: `${a.name} — card bill`, amount: owed, currency: a.currency, dueDate: occ,
        type: 'cc_repayment', status: 'upcoming', snoozedUntil: null,
        accountId: null, toAccountId: a.id, loanId: null, billReminderId: null, categoryId: null,
        principalAmount: null, interestAmount: null,
      }, occ);
    }
  }
  // Loans: EMI on due_day each month.
  for (const l of loans.filter((x) => x.status === 'active' && x.due_day && x.monthly_emi)) {
    for (const off of [-1, 0, 1]) {
      const m = addMonths(todayD, off);
      const occ = occurrenceForDay(m.getFullYear(), m.getMonth(), l.due_day!);
      const month = occ.slice(0, 7);
      if (paidInMonth(month, (t) => t.type === 'loan_payment' && t.loan_id === l.id)) continue;
      consider({
        key: `loan:${l.id}:${occ}`, sourceKind: 'loan', sourceId: l.id,
        title: `${l.name} — EMI`, amount: Number(l.monthly_emi), currency: mainCurrency, dueDate: occ,
        type: 'loan_payment', status: 'upcoming', snoozedUntil: null,
        accountId: l.payment_account_id, toAccountId: null, loanId: l.id, billReminderId: null, categoryId: null,
        principalAmount: Number(l.monthly_emi), interestAmount: 0,
      }, occ);
    }
  }
  // Custom bill reminders.
  for (const b of billReminders.filter((x) => x.active)) {
    const amountMain = b.amount_original != null ? Math.round(Number(b.amount_original) * Number(b.exchange_rate || 1) * 100) / 100 : Number(b.amount ?? 0);
    const base = {
      sourceKind: 'custom' as const, sourceId: b.id, title: b.title, amount: amountMain,
      currency: b.currency || mainCurrency, status: 'upcoming' as const, snoozedUntil: null,
      accountId: b.account_id, toAccountId: b.to_account_id, loanId: b.loan_id,
      billReminderId: b.id, categoryId: b.category_id,
      principalAmount: b.bill_type === 'loan_payment' ? amountMain : null,
      interestAmount: b.bill_type === 'loan_payment' ? 0 : null,
    };
    if (b.repeat_type === 'one_off' && b.one_off_date) {
      const occ = b.one_off_date;
      if (paidInMonth(occ.slice(0, 7), (t) => t.bill_reminder_id === b.id)) continue;
      consider({ ...base, key: `custom:${b.id}:${occ}`, dueDate: occ, type: b.bill_type }, occ);
      continue;
    }
    for (const off of [-1, 0, 1]) {
      const m = addMonths(todayD, off);
      const occ = occurrenceForDay(m.getFullYear(), m.getMonth(), b.due_day);
      const month = occ.slice(0, 7);
      if (paidInMonth(month, (t) => t.bill_reminder_id === b.id)) continue;
      consider({ ...base, key: `custom:${b.id}:${occ}`, dueDate: occ, type: b.bill_type }, occ);
    }
  }
  return out.sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0));
}

export function daysUntil(dueDate: string, today: string): number {
  return Math.round((parseISODate(dueDate).getTime() - parseISODate(today).getTime()) / 86400000);
}
