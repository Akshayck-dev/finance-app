import { describe, it, expect } from 'vitest';
import { dueDates, planGeneration, buildInstance, advanceDate } from './recurring';
import type { RecurringTx } from './types';

function rec(over: Partial<RecurringTx> = {}): RecurringTx {
  return {
    id: 'r1', user_id: 'u', type: 'expense', amount_original: 500, currency: 'INR', exchange_rate: 1,
    account_id: 'bank2', to_account_id: null, category_id: 'groceries', loan_id: null,
    principal_amount: null, interest_amount: null, note: 'Groceries',
    frequency: 'monthly', next_date: '2026-11-01', start_date: '2026-11-01', end_date: null,
    last_generated_date: null, skipped_dates: [], active: true, ...over,
  };
}

describe('Phase 3 — recurring due dates', () => {
  it('monthly recurrence starting 1 Nov generates 1 Nov and 1 Dec by 15 Dec', () => {
    expect(dueDates(rec(), '2026-12-15')).toEqual(['2026-11-01', '2026-12-01']);
  });
  it('monthly advance clamps to month end (31 Jan -> 28 Feb)', () => {
    expect(advanceDate('2026-01-31', 'monthly', 31)).toBe('2026-02-28');
  });
  it('weekly and daily advance correctly', () => {
    expect(advanceDate('2026-12-01', 'weekly')).toBe('2026-12-08');
    expect(advanceDate('2026-12-01', 'daily')).toBe('2026-12-02');
  });
  it('end date stops generation, and a skipped date is never generated', () => {
    expect(dueDates(rec({ end_date: '2026-11-30' }), '2026-12-15')).toEqual(['2026-11-01']);
    expect(dueDates(rec({ skipped_dates: ['2026-12-01'] }), '2026-12-15')).toEqual(['2026-11-01']);
  });
});

describe('Phase 3 — recurring generation is idempotent', () => {
  it('generating twice for the same due dates creates no duplicates', () => {
    const r = rec();
    const first = planGeneration([r], new Set(), '2026-12-15');
    expect(first.instances.map((i) => i.due_date)).toEqual(['2026-11-01', '2026-12-01']);
    // Simulate the instances now existing in the database:
    const existing = new Set(first.instances.map((i) => `${i.recurring_id}|${i.due_date}`));
    const second = planGeneration([r], existing, '2026-12-15');
    expect(second.instances).toEqual([]);
    // And a paused rule generates nothing at all.
    expect(planGeneration([rec({ active: false })], new Set(), '2026-12-15').instances).toEqual([]);
  });
  it('a generated instance freezes its converted amount and carries the due date', () => {
    const inst = buildInstance(rec({ currency: 'USD', exchange_rate: 83, amount_original: 10 }), '2026-12-01');
    expect(inst.amount_main).toBe(830);
    expect(inst.due_date).toBe('2026-12-01');
    expect(inst.recurring_id).toBe('r1');
  });
  it('next_date advances past today after generation', () => {
    const plan = planGeneration([rec()], new Set(), '2026-12-15');
    expect(plan.updates[0].next_date).toBe('2027-01-01');
    expect(plan.updates[0].last_generated_date).toBe('2026-12-01');
  });
});
