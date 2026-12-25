import type { Frequency, RecurringTx } from './types';
import { convertToMain } from './calculations';

// Recurring transactions — pure, testable engine.
// Idempotency: every generated instance is keyed by (recurring_id, due_date).
// The database enforces it with a unique index, and planGeneration() also
// skips any due date that already has an instance, so generating twice
// for the same dates can never duplicate a transaction.

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function parseISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function daysInMonth(y: number, m: number): number { return new Date(y, m + 1, 0).getDate(); }

export function advanceDate(dateStr: string, frequency: Frequency, anchorDay?: number): string {
  const d = parseISODate(dateStr);
  if (frequency === 'daily') { d.setDate(d.getDate() + 1); return toISODate(d); }
  if (frequency === 'weekly') { d.setDate(d.getDate() + 7); return toISODate(d); }
  if (frequency === 'monthly') {
    const anchor = anchorDay ?? d.getDate();
    let y = d.getFullYear(); let m = d.getMonth() + 1;
    if (m > 11) { m = 0; y += 1; }
    return toISODate(new Date(y, m, Math.min(anchor, daysInMonth(y, m))));
  }
  // yearly
  const anchor = anchorDay ?? d.getDate();
  return toISODate(new Date(d.getFullYear() + 1, d.getMonth(), Math.min(anchor, daysInMonth(d.getFullYear() + 1, d.getMonth()))));
}

/** All due dates from `from` up to and including `until`, honouring end date and skips. */
export function dueDates(rec: Pick<RecurringTx, 'next_date' | 'start_date' | 'end_date' | 'frequency' | 'skipped_dates'>, until: string): string[] {
  const out: string[] = [];
  const skipped = new Set(rec.skipped_dates ?? []);
  const anchor = parseISODate(rec.start_date ?? rec.next_date).getDate();
  let cur = rec.next_date;
  let guard = 0;
  while (cur <= until && guard < 3660) {
    guard += 1;
    if ((!rec.end_date || cur <= rec.end_date) && !skipped.has(cur)) out.push(cur);
    cur = advanceDate(cur, rec.frequency, anchor);
  }
  return out;
}

/** First due date strictly after `until` (the new next_date after generation). */
export function nextDueAfter(rec: Pick<RecurringTx, 'next_date' | 'start_date' | 'frequency'>, until: string): string {
  const anchor = parseISODate(rec.start_date ?? rec.next_date).getDate();
  let cur = rec.next_date;
  let guard = 0;
  while (cur <= until && guard < 3660) { guard += 1; cur = advanceDate(cur, rec.frequency, anchor); }
  return cur;
}

export interface PlannedInstance {
  recurring_id: string; due_date: string;
  type: RecurringTx['type']; amount_original: number; currency: string;
  exchange_rate: number; amount_main: number;
  account_id: string; to_account_id: string | null; category_id: string | null; loan_id: string | null;
  principal_amount: number | null; interest_amount: number | null; note: string | null;
}

export function buildInstance(rec: RecurringTx, dueDate: string): PlannedInstance {
  const amountMain = convertToMain(Number(rec.amount_original), Number(rec.exchange_rate || 1));
  const isLoan = rec.type === 'loan_payment';
  return {
    recurring_id: rec.id, due_date: dueDate, type: rec.type,
    amount_original: Number(rec.amount_original), currency: rec.currency,
    exchange_rate: Number(rec.exchange_rate || 1), amount_main: amountMain,
    account_id: rec.account_id, to_account_id: rec.to_account_id,
    category_id: rec.category_id, loan_id: rec.loan_id,
    principal_amount: isLoan ? (rec.principal_amount != null ? convertToMain(Number(rec.principal_amount), Number(rec.exchange_rate || 1)) : amountMain) : null,
    interest_amount: isLoan ? (rec.interest_amount != null ? convertToMain(Number(rec.interest_amount), Number(rec.exchange_rate || 1)) : 0) : null,
    note: rec.note ? `${rec.note} (recurring · ${dueDate})` : `Recurring · ${dueDate}`,
  };
}

export interface GenerationPlan {
  instances: PlannedInstance[];
  /** recurring id -> new next_date / last_generated_date to write back */
  updates: { id: string; next_date: string; last_generated_date: string | null }[];
}

/**
 * Pure planner: given active recurrences and the set of already-generated
 * keys (`recurring_id|due_date`), decide what to create. Calling it twice
 * with the second call's existing set updated returns zero new instances —
 * that is the idempotency guarantee, tested in recurring.test.ts.
 */
export function planGeneration(
  recurrences: RecurringTx[],
  existingKeys: Set<string>,
  today: string,
): GenerationPlan {
  const instances: PlannedInstance[] = [];
  const updates: GenerationPlan['updates'] = [];
  for (const rec of recurrences) {
    if (!rec.active) continue;
    const due = dueDates(rec, today);
    let last: string | null = rec.last_generated_date;
    for (const d of due) {
      if (existingKeys.has(`${rec.id}|${d}`)) { last = last && last > d ? last : d; continue; }
      instances.push(buildInstance(rec, d));
      last = last && last > d ? last : d;
    }
    updates.push({ id: rec.id, next_date: nextDueAfter(rec, today), last_generated_date: last });
  }
  return { instances, updates };
}
