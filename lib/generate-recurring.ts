import { getUser } from './supabase/server';
import { planGeneration } from './recurring';
import { deriveLoanRemaining } from './calculations';
import { toISODate } from './recurring';

// Generates due recurring instances. There is no always-on server, so this
// runs on Home load (and from the manual "Generate due now" button / API).
// It is idempotent: planGeneration() skips already-generated due dates, and
// the database unique index on (user_id, recurring_id, recurring_due_date)
// rejects any duplicate that races past the check (error 23505 is ignored).
export async function generateDueRecurring(todayOverride?: string): Promise<{ generated: number; checked: number }> {
  const { supabase, user } = await getUser();
  if (!supabase || !user) return { generated: 0, checked: 0 };
  const today = todayOverride ?? toISODate(new Date());
  const { data: recs } = await supabase.from('recurring_transactions').select('*').eq('user_id', user.id).eq('active', true);
  const recurrences = (recs ?? []) as any[];
  if (recurrences.length === 0) return { generated: 0, checked: 0 };
  const { data: existing } = await supabase.from('transactions').select('recurring_id,recurring_due_date').eq('user_id', user.id).not('recurring_id', 'is', null);
  const existingKeys = new Set<string>((existing ?? []).map((e: any) => `${e.recurring_id}|${e.recurring_due_date}`));
  const plan = planGeneration(recurrences as any, existingKeys, today);
  let generated = 0;
  for (const inst of plan.instances) {
    const { error } = await supabase.from('transactions').insert({
      user_id: user.id, type: inst.type, amount_original: inst.amount_original, currency: inst.currency,
      exchange_rate: inst.exchange_rate, amount_main: inst.amount_main, date: inst.due_date,
      account_id: inst.account_id, to_account_id: inst.to_account_id, category_id: inst.category_id,
      loan_id: inst.loan_id, principal_amount: inst.principal_amount, interest_amount: inst.interest_amount,
      note: inst.note, recurring_id: inst.recurring_id, recurring_due_date: inst.due_date,
    });
    if (error) {
      if ((error as any).code === '23505') continue; // already generated — idempotency
      continue; // one bad instance must not block the rest
    }
    generated += 1;
    if (inst.type === 'loan_payment' && inst.loan_id) {
      // Keep the cached loan balance in sync (the app always derives it).
      const { data: loan } = await supabase.from('loans').select('*').eq('id', inst.loan_id).single();
      if (loan) {
        const { data: txs } = await supabase.from('transactions').select('loan_id,type,principal_amount,amount_main').eq('loan_id', inst.loan_id).eq('type', 'loan_payment');
        const remaining = deriveLoanRemaining(loan as any, (txs ?? []) as any);
        await supabase.from('loans').update({ remaining_balance: Math.max(0, remaining), status: remaining <= 0 ? 'paid_off' : 'active' }).eq('id', inst.loan_id);
      }
    }
  }
  for (const u of plan.updates) {
    await supabase.from('recurring_transactions').update({ next_date: u.next_date, last_generated_date: u.last_generated_date }).eq('id', u.id);
  }
  return { generated, checked: recurrences.length };
}
