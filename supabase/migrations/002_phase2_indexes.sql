-- Personal Finance — Phase 2 migration.
-- The 001 schema already has loans, multi-currency columns and RLS.
-- This migration only adds indexes for the Phase 2 screens (loans list,
-- CSV export date range) and documents that loans.remaining_balance is a
-- cached copy of the derived value (original_amount − principal paid).
-- The app always derives the remaining balance from transactions; the
-- stored column is updated on EMI payment / edit / delete for convenience.
-- Idempotent: safe to run after 001, and safe to re-run.
create index if not exists transactions_user_date_idx on public.transactions (user_id, date);
create index if not exists transactions_loan_idx on public.transactions (loan_id);
create index if not exists loans_user_idx on public.loans (user_id);
comment on column public.loans.remaining_balance is 'Cached derived value: original_amount minus principal paid (loan_payment transactions). The app derives it from transactions; do not treat this column as the source of truth.';
comment on column public.transactions.amount_main is 'Frozen converted amount in the user main currency at entry: amount_original * exchange_rate. Never recomputed when rates change.';
