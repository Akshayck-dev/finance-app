-- Personal Finance — Phase 1 schema, designed for Phases 1-3.
-- Run in Supabase SQL Editor. RLS: every row belongs to one user (user_id = auth.uid()).
create extension if not exists "pgcrypto";
-- profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  main_currency text not null default 'INR',
  dark_mode boolean not null default false,
  created_at timestamptz not null default now()
);
-- accounts
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('cash','bank','wallet','credit_card')),
  name text not null,
  currency text not null default 'INR',
  opening_balance numeric(14,2) not null default 0, -- bank/cash/wallet: opening balance; credit_card: opening amount OWED
  linked_bank_account_id uuid references public.accounts(id) on delete set null,
  credit_limit numeric(14,2),
  statement_day int check (statement_day between 1 and 31),
  due_day int check (due_day between 1 and 31),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
-- categories (user_id null = built-in default)
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  name text not null,
  icon text not null default '•',
  color text not null default '#94a3b8',
  kind text not null check (kind in ('income','expense')),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
-- loans (schema now, UI in Phase 2)
-- NOTE: loans is created BEFORE transactions on purpose: transactions.loan_id
-- and recurring_transactions.loan_id both reference public.loans(id), and a
-- CREATE TABLE with a foreign key to a table that does not exist yet fails.
-- loans only references accounts, which is already created above.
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
-- transactions (all types; loan_payment / loan_received included in schema for Phase 2)
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('income','expense','transfer','cc_repayment','loan_payment','refund','loan_received')),
  amount_original numeric(14,2) not null check (amount_original > 0),
  currency text not null default 'INR',
  exchange_rate numeric(14,6) not null default 1,
  amount_main numeric(14,2) not null, -- frozen at entry: amount_original * exchange_rate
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
-- Phase 3 tables (schema now, UI later)
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid references public.categories(id) on delete cascade,
  month text not null, -- YYYY-MM
  limit_main numeric(14,2) not null,
  unique(user_id, category_id, month)
);
create table if not exists public.recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('income','expense','transfer','cc_repayment','loan_payment')),
  amount_original numeric(14,2) not null,
  currency text not null default 'INR',
  exchange_rate numeric(14,6) not null default 1,
  account_id uuid references public.accounts(id) on delete cascade,
  to_account_id uuid references public.accounts(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  loan_id uuid references public.loans(id) on delete set null,
  note text,
  frequency text not null default 'monthly' check (frequency in ('daily','weekly','monthly','yearly')),
  next_date date not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.bill_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid references public.accounts(id) on delete cascade,
  title text not null,
  due_day int not null check (due_day between 1 and 31),
  amount numeric(14,2),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
-- RLS on every table
alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.loans enable row level security;
alter table public.budgets enable row level security;
alter table public.recurring_transactions enable row level security;
alter table public.bill_reminders enable row level security;
-- Helper: drop-then-create policies (idempotent re-runs)
do $$ declare t text; begin
  for t in select unnest(array['profiles','accounts','categories','transactions','loans','budgets','recurring_transactions','bill_reminders']) loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    if t = 'profiles' then
      execute format('create policy "own rows" on public.%I for all using (id = auth.uid()) with check (id = auth.uid())', t);
    elsif t = 'categories' then
      execute format('create policy "own rows" on public.%I for all using (user_id = auth.uid() or user_id is null) with check (user_id = auth.uid())', t);
    else
      execute format('create policy "own rows" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    end if;
  end loop;
end $$;
-- Auto-create profile + default categories on sign-up
create or replace function public.handle_new_user() returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, main_currency) values (new.id, 'INR') on conflict (id) do nothing;
  insert into public.categories (user_id, name, icon, color, kind) values
    (new.id,'Groceries','🛒','#22c55e','expense'),(new.id,'Dining','🍽️','#f97316','expense'),
    (new.id,'Transport','🚌','#3b82f6','expense'),(new.id,'Fuel','⛽','#eab308','expense'),
    (new.id,'Rent','🏠','#8b5cf6','expense'),(new.id,'Utilities','💡','#facc15','expense'),
    (new.id,'Phone / Internet','📱','#06b6d4','expense'),(new.id,'Shopping','🛍️','#ec4899','expense'),
    (new.id,'Health','❤️','#ef4444','expense'),(new.id,'Education','📚','#6366f1','expense'),
    (new.id,'Entertainment','🎬','#a855f7','expense'),(new.id,'Travel','✈️','#14b8a6','expense'),
    (new.id,'Family','👪','#f59e0b','expense'),(new.id,'Subscriptions','🔁','#64748b','expense'),
    (new.id,'Fees','🧾','#78716c','expense'),(new.id,'Other','•','#94a3b8','expense'),
    (new.id,'Salary','💼','#16a34a','income'),(new.id,'Other Income','💰','#059669','income');
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
-- Never store card numbers / CVVs / PINs / bank logins: there is no column for them, by design.
