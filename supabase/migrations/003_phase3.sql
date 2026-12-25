-- Personal Finance — Phase 3 migration.
-- Extends the Phase 1 schema for recurring transactions, budgets and bills.
-- Idempotent: safe to run after 001 + 002, and safe to re-run.
-- Ordering check (2026-12-25): every table this file references — loans,
-- categories, accounts, recurring_transactions, bill_reminders,
-- transactions — is created in 001 (loans before transactions, fixed
-- 2026-12-25) and repaired by 002 if needed, so no FK in this file can
-- point at a table that does not exist yet. Run the FIXED 001, then 002,
-- then this file, in that order, on a project that ran the broken 001.
-- This file itself needed no logic change; it already uses
-- ADD COLUMN IF NOT EXISTS throughout.
-- 1. Recurring rules get start/end dates, last-generated tracking and a
--    skipped-dates list (skipping one occurrence must never create it later).
alter table public.recurring_transactions
  add column if not exists start_date date,
  add column if not exists end_date date,
  add column if not exists last_generated_date date,
  add column if not exists skipped_dates text[] not null default '{}',
  add column if not exists principal_amount numeric(14,2),
  add column if not exists interest_amount numeric(14,2);
-- Backfill start_date from next_date where missing.
update public.recurring_transactions set start_date = next_date where start_date is null;
-- 2. Transactions generated from a recurring rule are keyed by
--    (user_id, recurring_id, recurring_due_date) — the idempotency key.
--    The unique index makes a duplicate insert fail instead of double-posting.
alter table public.transactions
  add column if not exists recurring_id uuid references public.recurring_transactions(id) on delete set null,
  add column if not exists recurring_due_date date,
  add column if not exists bill_reminder_id uuid references public.bill_reminders(id) on delete set null;
create unique index if not exists transactions_recurring_instance_idx
  on public.transactions (user_id, recurring_id, recurring_due_date)
  where recurring_id is not null;
create index if not exists transactions_bill_reminder_idx on public.transactions (bill_reminder_id);
-- 3. Bill reminders get a type, repeat, currency and occurrence state.
alter table public.bill_reminders
  add column if not exists bill_type text not null default 'expense' check (bill_type in ('expense','cc_repayment','loan_payment')),
  add column if not exists category_id uuid references public.categories(id) on delete set null,
  add column if not exists loan_id uuid references public.loans(id) on delete set null,
  add column if not exists to_account_id uuid references public.accounts(id) on delete set null,
  add column if not exists amount_original numeric(14,2),
  add column if not exists currency text not null default 'INR',
  add column if not exists exchange_rate numeric(14,6) not null default 1,
  add column if not exists repeat_type text not null default 'monthly' check (repeat_type in ('monthly','one_off')),
  add column if not exists one_off_date date,
  add column if not exists note text,
  add column if not exists snoozed_until date,
  add column if not exists dismissed_dates text[] not null default '{}',
  add column if not exists last_paid_date date;
-- Backfill amount_original from the legacy amount column.
update public.bill_reminders set amount_original = amount where amount_original is null;
-- 4. Snoozing / dismissing ONE occurrence of any bill (card, loan, custom)
--    without deleting the recurring bill.
create table if not exists public.bill_snoozes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_kind text not null check (source_kind in ('card','loan','custom')),
  source_id uuid not null,
  occurrence_date date not null,
  snoozed_until date,
  dismissed boolean not null default false,
  created_at timestamptz not null default now(),
  unique(user_id, source_kind, source_id, occurrence_date)
);
alter table public.bill_snoozes enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'bill_snoozes' and policyname = 'own rows') then
    create policy "own rows" on public.bill_snoozes for all using (user_id = auth.uid()) with check (user_id = auth.uid());
  end if;
end $$;
create index if not exists bill_snoozes_user_idx on public.bill_snoozes (user_id);
create index if not exists budgets_user_month_idx on public.budgets (user_id, month);
create index if not exists recurring_user_idx on public.recurring_transactions (user_id);
