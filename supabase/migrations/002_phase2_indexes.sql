-- Personal Finance — Phase 2 migration.
-- The 001 schema already has loans, multi-currency columns and RLS.
-- This migration only adds indexes for the Phase 2 screens (loans list,
-- CSV export date range) and documents that loans.remaining_balance is a
-- cached copy of the derived value (original_amount − principal paid).
-- The app always derives the remaining balance from transactions; the
-- stored column is updated on EMI payment / edit / delete for convenience.
-- Idempotent: safe to run after 001, and safe to re-run.
--
-- REPAIR (2026-12-25): the original 001 created public.transactions BEFORE
-- public.loans, but transactions.loan_id references public.loans(id).
-- A CREATE TABLE with a foreign key to a table that does not exist yet
-- fails, so on a project where 001 ran in that order the transactions
-- table was left missing its loan_id column (and 002 then failed with
-- "ERROR: 42703: column loan_id does not exist" on transactions_loan_idx).
-- 001 has been fixed (loans now created before transactions), and this
-- migration is now defensive as well: it re-creates any missing table /
-- column first, so re-running 001 then 002 repairs the live project
-- instead of failing again. The repair steps are no-ops on a clean
-- project where 001 ran in the fixed order.
--
-- 0. Repair: make sure the tables/columns 002 depends on exist.
--    loans only references accounts (created in 001), so it is safe here.
create table if not exists public.loans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  lender text,
  original_amount numeric(14,2) not null,
  remaining_balance numeric(14,2) not null,
  interest_rate numeric(6,3),
  monthly_emi numeric(14,2),
  due_day int check (due_day between 1 and 31),
  start_date date,
  end_date date,
  payment_account_id uuid references public.accounts(id) on delete set null,
  status text not null default 'active' check (status in ('active','paid_off','closed')),
  created_at timestamptz not null default now()
);
-- If transactions was created without loan_id (the broken state), add it
-- and the other Phase 1/2 columns 002 depends on. amount_main is added
-- nullable first, backfilled from amount_original * exchange_rate, then
-- made NOT NULL to match 001 — adding it NOT NULL with no default would
-- fail on a table that already has rows.
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('income','expense','transfer','cc_repayment','loan_payment','refund','loan_received')),
  amount_original numeric(14,2) not null check (amount_original > 0),
  currency text not null default 'INR',
  exchange_rate numeric(14,6) not null default 1,
  amount_main numeric(14,2) not null,
  date date not null,
  account_id uuid not null references public.accounts(id) on delete restrict,
  to_account_id uuid references public.accounts(id) on delete restrict,
  category_id uuid references public.categories(id) on delete set null,
  loan_id uuid references public.loans(id) on delete set null,
  principal_amount numeric(14,2),
  interest_amount numeric(14,2),
  note text,
  parent_transaction_id uuid references public.transactions(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.transactions
  add column if not exists loan_id uuid references public.loans(id) on delete set null,
  add column if not exists amount_main numeric(14,2),
  add column if not exists principal_amount numeric(14,2),
  add column if not exists interest_amount numeric(14,2);
update public.transactions set amount_main = amount_original * exchange_rate where amount_main is null;
alter table public.transactions alter column amount_main set not null;
-- 1. Indexes. These come before the RLS repair below on purpose: if
-- policy creation ever failed, the indexes would still exist.
create index if not exists transactions_user_date_idx on public.transactions (user_id, date);
create index if not exists transactions_loan_idx on public.transactions (loan_id);
create index if not exists loans_user_idx on public.loans (user_id);
-- 2. RLS must be on if the repair above created either table in a project
-- where 001 only partially ran.
alter table public.loans enable row level security;
alter table public.transactions enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'loans' and policyname = 'own rows') then
    create policy "own rows" on public.loans for all using (user_id = auth.uid()) with check (user_id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'transactions' and policyname = 'own rows') then
    create policy "own rows" on public.transactions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
  end if;
end $$;
comment on column public.loans.remaining_balance is 'Cached derived value: original_amount minus principal paid (loan_payment transactions). The app derives it from transactions; do not treat this column as the source of truth.';
comment on column public.transactions.amount_main is 'Frozen converted amount in the user main currency at entry: amount_original * exchange_rate. Never recomputed when rates change.';
