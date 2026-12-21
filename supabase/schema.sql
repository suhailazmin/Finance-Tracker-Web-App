-- Finance Tracker database schema
-- Run once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.

-- Categories (Groceries, Petrol, Food, Bills, Transport, Salary...)
create table categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  type text not null check (type in ('income','expense')),
  color text default '#64748b',
  -- normal: spending or income; transfer: between your own accounts (savings, card bills), counted as
  -- neither; refund: money back on a purchase, lowers spending (income categories only)
  kind text not null default 'normal' check (kind in ('normal','transfer','refund') and (kind <> 'refund' or type = 'income')),
  unique (user_id, name)
);

-- Transactions (all amounts in RM, always positive; type says direction)
create table transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  description text not null,
  amount numeric(12,2) not null check (amount > 0),
  type text not null check (type in ('income','expense')),
  category_id uuid references categories on delete set null,
  source text default 'manual',          -- manual | maybank | cimb | tng | generic | recurring
  import_hash text,                       -- for skipping duplicate imports
  created_at timestamptz default now(),
  unique (user_id, import_hash)
);

-- Auto-categorization rules (keyword -> category)
create table category_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  keyword text not null,                  -- e.g. 'PETRONAS'
  category_id uuid not null references categories on delete cascade,
  priority int default 0                  -- higher wins (GRABFOOD before GRAB)
);

-- Monthly budgets
create table budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  category_id uuid not null references categories on delete cascade,
  month date not null,                    -- always the 1st, e.g. 2026-10-01
  limit_amount numeric(12,2) not null check (limit_amount > 0),
  unique (user_id, category_id, month)
);

-- Savings goals (e.g. Emergency Fund)
create table savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  target_amount numeric(12,2) not null check (target_amount > 0),
  current_amount numeric(12,2) not null default 0,
  target_date date
);

create index on transactions (user_id, date);

-- Row Level Security: each user only sees their own rows
do $$
declare t text;
begin
  foreach t in array array['categories','transactions','category_rules','budgets','savings_goals']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "own rows" on %I for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
end $$;

-- Give every new user the recommended categories (src/lib/defaultCategories.ts) and Malaysian merchant rules
create or replace function public.seed_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into categories (user_id, name, type, color, kind) values
    (new.id, 'Food & Drinks', 'expense', '#dc2626', 'normal'),
    (new.id, 'Transportation', 'expense', '#7c3aed', 'normal'),
    (new.id, 'Housing', 'expense', '#92400e', 'normal'),
    (new.id, 'Shopping', 'expense', '#db2777', 'normal'),
    (new.id, 'Bills & Utilities', 'expense', '#2563eb', 'normal'),
    (new.id, 'Health & Medical', 'expense', '#0891b2', 'normal'),
    (new.id, 'Entertainment', 'expense', '#c026d3', 'normal'),
    (new.id, 'Education', 'expense', '#ca8a04', 'normal'),
    (new.id, 'Family & Personal', 'expense', '#0d9488', 'normal'),
    (new.id, 'Travel', 'expense', '#16a34a', 'normal'),
    (new.id, 'Insurance', 'expense', '#059669', 'normal'),
    (new.id, 'Gifts & Donations', 'expense', '#ea580c', 'normal'),
    (new.id, 'Debt & Loan Payments', 'expense', '#64748b', 'normal'),
    (new.id, 'Savings & Investments', 'expense', '#059669', 'transfer'),
    (new.id, 'Credit Card Payment', 'expense', '#7c3aed', 'transfer'),
    (new.id, 'Own Account Transfer', 'expense', '#0891b2', 'transfer'),
    (new.id, 'Other Expenses', 'expense', '#64748b', 'normal'),
    (new.id, 'Salary', 'income', '#059669', 'normal'),
    (new.id, 'Freelance & Side Income', 'income', '#0d9488', 'normal'),
    (new.id, 'Business Income', 'income', '#2563eb', 'normal'),
    (new.id, 'Bonus & Rewards', 'income', '#ca8a04', 'normal'),
    (new.id, 'Investment Returns', 'income', '#16a34a', 'normal'),
    (new.id, 'Allowance', 'income', '#7c3aed', 'normal'),
    (new.id, 'Refund', 'income', '#db2777', 'refund'),
    (new.id, 'Transfer from Savings', 'income', '#0891b2', 'transfer'),
    (new.id, 'Other Income', 'income', '#64748b', 'normal');

  insert into category_rules (user_id, keyword, category_id, priority)
  select new.id, r.keyword, c.id, r.priority
  from (values
    ('GRABFOOD', 'Food & Drinks', 'expense', 10), ('FOODPANDA', 'Food & Drinks', 'expense', 0), ('SHOPEEFOOD', 'Food & Drinks', 'expense', 0),
    ('MCDONALD', 'Food & Drinks', 'expense', 0), ('KFC', 'Food & Drinks', 'expense', 0), ('MAMAK', 'Food & Drinks', 'expense', 0),
    ('TEALIVE', 'Food & Drinks', 'expense', 0), ('STARBUCKS', 'Food & Drinks', 'expense', 0), ('ZUS COFFEE', 'Food & Drinks', 'expense', 0),
    ('JAYA GROCER', 'Food & Drinks', 'expense', 0), ('VILLAGE GROCER', 'Food & Drinks', 'expense', 0), ('LOTUS', 'Food & Drinks', 'expense', 0),
    ('MYDIN', 'Food & Drinks', 'expense', 0), ('AEON', 'Food & Drinks', 'expense', 0), ('99 SPEEDMART', 'Food & Drinks', 'expense', 0),
    ('NSK', 'Food & Drinks', 'expense', 0), ('GIANT', 'Food & Drinks', 'expense', 0), ('GRAB', 'Transportation', 'expense', 1),
    ('PETRONAS', 'Transportation', 'expense', 0), ('SHELL', 'Transportation', 'expense', 0), ('PETRON', 'Transportation', 'expense', 0),
    ('BHP', 'Transportation', 'expense', 0), ('CALTEX', 'Transportation', 'expense', 0), ('RAPID KL', 'Transportation', 'expense', 0),
    ('MRT', 'Transportation', 'expense', 0), ('LRT', 'Transportation', 'expense', 0), ('PLUS', 'Transportation', 'expense', 0),
    ('SMARTTAG', 'Transportation', 'expense', 0), ('PARKING', 'Transportation', 'expense', 0), ('RENT', 'Housing', 'expense', 0),
    ('SEWA', 'Housing', 'expense', 0), ('SHOPEE', 'Shopping', 'expense', 0), ('LAZADA', 'Shopping', 'expense', 0),
    ('UNIQLO', 'Shopping', 'expense', 0), ('TNB', 'Bills & Utilities', 'expense', 0), ('AIR SELANGOR', 'Bills & Utilities', 'expense', 0),
    ('UNIFI', 'Bills & Utilities', 'expense', 0), ('MAXIS', 'Bills & Utilities', 'expense', 0), ('CELCOM', 'Bills & Utilities', 'expense', 0),
    ('DIGI', 'Bills & Utilities', 'expense', 0), ('U MOBILE', 'Bills & Utilities', 'expense', 0), ('ASTRO', 'Bills & Utilities', 'expense', 0),
    ('IWK', 'Bills & Utilities', 'expense', 0), ('GUARDIAN', 'Health & Medical', 'expense', 0), ('WATSONS', 'Health & Medical', 'expense', 0),
    ('CARING PHARMACY', 'Health & Medical', 'expense', 0), ('KLINIK', 'Health & Medical', 'expense', 0), ('CLINIC', 'Health & Medical', 'expense', 0),
    ('HOSPITAL', 'Health & Medical', 'expense', 0), ('NETFLIX', 'Entertainment', 'expense', 0), ('SPOTIFY', 'Entertainment', 'expense', 0),
    ('DISNEY', 'Entertainment', 'expense', 0), ('GSC', 'Entertainment', 'expense', 0), ('TGV', 'Entertainment', 'expense', 0),
    ('STEAM', 'Entertainment', 'expense', 0), ('UDEMY', 'Education', 'expense', 0), ('COURSERA', 'Education', 'expense', 0),
    ('MPH', 'Education', 'expense', 0), ('TUITION', 'Education', 'expense', 0), ('BARBER', 'Family & Personal', 'expense', 0),
    ('SALON', 'Family & Personal', 'expense', 0), ('AIRASIA', 'Travel', 'expense', 0), ('AGODA', 'Travel', 'expense', 0),
    ('BOOKING.COM', 'Travel', 'expense', 0), ('MALAYSIA AIRLINES', 'Travel', 'expense', 0), ('KLOOK', 'Travel', 'expense', 0),
    ('HOTEL', 'Travel', 'expense', 0), ('PRUDENTIAL', 'Insurance', 'expense', 0), ('AIA', 'Insurance', 'expense', 0),
    ('GREAT EASTERN', 'Insurance', 'expense', 0), ('ALLIANZ', 'Insurance', 'expense', 0), ('ETIQA', 'Insurance', 'expense', 0),
    ('TAKAFUL', 'Insurance', 'expense', 0), ('ZAKAT', 'Gifts & Donations', 'expense', 0), ('DERMA', 'Gifts & Donations', 'expense', 0),
    ('PTPTN', 'Debt & Loan Payments', 'expense', 0), ('AEON CREDIT', 'Debt & Loan Payments', 'expense', 10), ('LOAN', 'Debt & Loan Payments', 'expense', 0),
    ('ASB', 'Savings & Investments', 'expense', 0), ('TABUNG HAJI', 'Savings & Investments', 'expense', 0), ('STASHAWAY', 'Savings & Investments', 'expense', 0),
    ('CREDIT CARD', 'Credit Card Payment', 'expense', 0), ('CARD PAYMENT', 'Credit Card Payment', 'expense', 0), ('CC PAYMENT', 'Credit Card Payment', 'expense', 0),
    ('OWN ACCOUNT', 'Own Account Transfer', 'expense', 0), ('OWN ACC', 'Own Account Transfer', 'expense', 0), ('SALARY', 'Salary', 'income', 0),
    ('GAJI', 'Salary', 'income', 0), ('FREELANCE', 'Freelance & Side Income', 'income', 0), ('BONUS', 'Bonus & Rewards', 'income', 0),
    ('CASHBACK', 'Bonus & Rewards', 'income', 0), ('DIVIDEND', 'Investment Returns', 'income', 0), ('HIBAH', 'Investment Returns', 'income', 0),
    ('ALLOWANCE', 'Allowance', 'income', 0), ('ELAUN', 'Allowance', 'income', 0), ('REFUND', 'Refund', 'income', 0)
  ) as r(keyword, category, type, priority)
  join categories c on c.user_id = new.id and c.name = r.category and c.type = r.type;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.seed_new_user();

-- Recurring transactions (also in supabase/migrations/20261127_recurring_transactions.sql for existing projects)
create table if not exists recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  description text not null,
  amount numeric(12,2) not null check (amount > 0),
  type text not null check (type in ('income','expense')),
  category_id uuid references categories on delete set null,
  day_of_month int not null check (day_of_month between 1 and 31),  -- 29-31 fall back to the month's last day
  start_month date not null,              -- first month it applies (always the 1st)
  last_month date,                        -- last month it was added or skipped (always the 1st)
  auto_add boolean not null default true, -- false = ask first on the dashboard
  active boolean not null default true,   -- false = paused
  created_at timestamptz default now()
);

alter table recurring_transactions enable row level security;

drop policy if exists "own rows" on recurring_transactions;
create policy "own rows" on recurring_transactions for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Transactions it creates have source = 'recurring' and import_hash = 'recurring:<id>:<yyyy-MM>',
-- so the existing unique (user_id, import_hash) constraint stops a month being added twice.

-- Accounts and balances (also in supabase/migrations/20261202_accounts.sql for existing projects).
-- Credit cards hold a negative balance while money is owed; a transfer goes from account_id to to_account_id.
create table if not exists accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  type text not null check (type in ('bank','ewallet','cash','credit_card','savings','investment')),
  opening_balance numeric(12,2) not null default 0,  -- negative for money owed on a credit card
  opening_date date not null default current_date,  -- transactions from this date count towards the balance
  color text,
  archived boolean not null default false,
  created_at timestamptz default now(),
  unique (user_id, name)
);

alter table accounts enable row level security;
drop policy if exists "own rows" on accounts;
create policy "own rows" on accounts for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

alter table transactions add column if not exists account_id uuid references accounts on delete set null;
alter table transactions add column if not exists to_account_id uuid references accounts on delete set null;
create index if not exists transactions_account_idx on transactions (account_id) where account_id is not null;
create index if not exists transactions_to_account_idx on transactions (to_account_id) where to_account_id is not null;

-- a transfer can't go from an account to itself; either side may be a deleted account
alter table transactions drop constraint if exists transactions_transfer_check;
alter table transactions add constraint transactions_transfer_check
  check (account_id is null or to_account_id is null or account_id <> to_account_id);

-- recurring items can be paid from (or into) an account too
alter table recurring_transactions add column if not exists account_id uuid references accounts on delete set null;

-- Savings transfers linked to goals (also in supabase/migrations/20261203_goal_links.sql).
-- A goal's progress is its current_amount plus its linked transfers.
alter table transactions add column if not exists goal_id uuid references savings_goals on delete set null;
alter table recurring_transactions add column if not exists goal_id uuid references savings_goals on delete set null;
create index if not exists transactions_goal_idx on transactions (goal_id) where goal_id is not null;

-- Which statement import added a transaction (also in supabase/migrations/20261221_import_batches.sql).
-- Past imports groups by it, and removing an import deletes exactly its rows. Null for anything not
-- imported, and for imports made before this column existed.
alter table transactions add column if not exists import_batch_id uuid;
create index if not exists transactions_import_batch_idx on transactions (user_id, import_batch_id) where import_batch_id is not null;

-- Bill and budget reminders (also in supabase/migrations/20261204_reminders.sql). Written by the daily
-- job with the service role key; people can only see and change their own rows.
create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  bills boolean not null default true,    -- "TNB electricity is due tomorrow"
  budgets boolean not null default true,  -- "Food budget is almost used up"
  created_at timestamptz default now(),
  unique (user_id, endpoint)
);

alter table push_subscriptions enable row level security;
drop policy if exists "own rows" on push_subscriptions;
create policy "own rows" on push_subscriptions for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists sent_reminders (
  user_id uuid not null references auth.users on delete cascade,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table sent_reminders enable row level security;
drop policy if exists "read own" on sent_reminders;
create policy "read own" on sent_reminders for select to authenticated using (auth.uid() = user_id);

-- Links stay within one person's records (also in supabase/migrations/20261208_same_owner_links.sql):
-- a transaction, recurring item, budget or rule can only point at a category, account or savings goal
-- with the same user_id. Needs Postgres 15 or newer.

-- Drop the old id-only links (whatever they're named) so they can be replaced
do $$
declare r record;
begin
  for r in
    select conrelid::regclass as tbl, conname
    from pg_constraint
    where contype = 'f'
      and conrelid in ('public.transactions'::regclass, 'public.recurring_transactions'::regclass,
                       'public.category_rules'::regclass, 'public.budgets'::regclass)
      and confrelid in ('public.categories'::regclass, 'public.accounts'::regclass, 'public.savings_goals'::regclass)
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end $$;

-- Let each linked table be referenced by (id, user_id)
do $$
declare t text;
begin
  foreach t in array array['categories', 'accounts', 'savings_goals']
  loop
    if not exists (select 1 from pg_constraint where conname = t || '_id_user_id_key') then
      execute format('alter table %I add constraint %I unique (id, user_id)', t, t || '_id_user_id_key');
    end if;
  end loop;
end $$;

-- Deleting a category, account or goal still clears the link (only that column,
-- never user_id) or, for budgets and rules, removes them, as before.
alter table transactions
  add constraint transactions_category_owner_fkey foreign key (category_id, user_id)
    references categories (id, user_id) on delete set null (category_id),
  add constraint transactions_account_owner_fkey foreign key (account_id, user_id)
    references accounts (id, user_id) on delete set null (account_id),
  add constraint transactions_to_account_owner_fkey foreign key (to_account_id, user_id)
    references accounts (id, user_id) on delete set null (to_account_id),
  add constraint transactions_goal_owner_fkey foreign key (goal_id, user_id)
    references savings_goals (id, user_id) on delete set null (goal_id);

alter table recurring_transactions
  add constraint recurring_transactions_category_owner_fkey foreign key (category_id, user_id)
    references categories (id, user_id) on delete set null (category_id),
  add constraint recurring_transactions_account_owner_fkey foreign key (account_id, user_id)
    references accounts (id, user_id) on delete set null (account_id),
  add constraint recurring_transactions_goal_owner_fkey foreign key (goal_id, user_id)
    references savings_goals (id, user_id) on delete set null (goal_id);

alter table category_rules
  add constraint category_rules_category_owner_fkey foreign key (category_id, user_id)
    references categories (id, user_id) on delete cascade;

alter table budgets
  add constraint budgets_category_owner_fkey foreign key (category_id, user_id)
    references categories (id, user_id) on delete cascade;

-- Transfers survive deleting an account (also in supabase/migrations/20261208_transfers_survive_account_delete.sql):
-- deleting the "from" account keeps the transfer with its "to" account; deleting the "to" account keeps it
-- as a transfer out of the "from" account, under a transfer category.
-- Runs just before an account is deleted, while its transfers still point at it. Runs as the owner
-- so it can add the category, and only ever touches rows of the account's own user.
create or replace function public.keep_transfers_on_account_delete()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  cat uuid;
  candidate text;
begin
  -- the whole user is being deleted: nothing to keep
  if not exists (select 1 from auth.users where id = old.user_id) then
    return old;
  end if;
  if not exists (select 1 from transactions where user_id = old.user_id and to_account_id = old.id) then
    return old;
  end if;

  select id into cat from categories
    where user_id = old.user_id and type = 'expense' and kind = 'transfer'
    order by (name = 'Own Account Transfer') desc, name
    limit 1;
  -- no transfer category yet: add one (the second name in case the first is taken by another kind)
  foreach candidate in array array['Own Account Transfer', 'Transfers to deleted accounts']
  loop
    exit when cat is not null;
    insert into categories (user_id, name, type, color, kind)
      values (old.user_id, candidate, 'expense', '#0891b2', 'transfer')
      on conflict (user_id, name) do nothing
      returning id into cat;
  end loop;

  -- money still left the "from" account, so it's an expense from there
  update transactions t set type = 'expense'
    where t.user_id = old.user_id and t.to_account_id = old.id and t.type <> 'expense';
  update transactions t set category_id = cat
    where t.user_id = old.user_id and t.to_account_id = old.id
      and not exists (select 1 from categories c where c.id = t.category_id and c.type = 'expense' and c.kind = 'transfer');
  return old;
end;
$$;

drop trigger if exists keep_transfers_on_account_delete on accounts;
create trigger keep_transfers_on_account_delete
  before delete on accounts
  for each row execute function public.keep_transfers_on_account_delete();

-- Deleting a goal or an account hides it (deleted_at) instead of removing it, so Undo brings it back
-- with every transaction and recurring item still linked (migrations/20261210_soft_delete_goals_accounts.sql).
-- A real delete (old app versions, or the whole user going) still works as above.
alter table savings_goals add column if not exists deleted_at timestamptz;
alter table accounts add column if not exists deleted_at timestamptz;

-- account names only need to be unique among accounts that aren't deleted
alter table accounts drop constraint if exists accounts_user_id_name_key;
create unique index if not exists accounts_user_id_name_live_key
  on accounts (user_id, name) where deleted_at is null;

-- Daily limits on receipt scanning (migrations/20261210_receipt_scan_limits.sql): each scan the Vercel
-- function sends to Claude is counted first. Defaults: 20 per user and 200 for everyone per day,
-- Malaysia time; change them in receipt_scan_settings.
create table if not exists receipt_scan_settings (
  id boolean primary key default true check (id),  -- a single row
  per_user_per_day int not null default 20 check (per_user_per_day >= 0),
  all_users_per_day int not null default 200 check (all_users_per_day >= 0)
);
insert into receipt_scan_settings (id) values (true) on conflict (id) do nothing;
-- row-level security with no policies: only the dashboard and the function below can see it
alter table receipt_scan_settings enable row level security;

create table if not exists receipt_scans (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  count int not null default 0 check (count >= 0),
  primary key (user_id, day)
);
alter table receipt_scans enable row level security;
-- you can see your own count, but only use_receipt_scan() can change it
drop policy if exists "read own" on receipt_scans;
create policy "read own" on receipt_scans for select to authenticated using (auth.uid() = user_id);

-- Takes one scan from today's allowance for the signed-in user. Returns
--   {"allowed": true,  "used": n, "limit": 20}
--   {"allowed": false, "reason": "user_limit" | "everyone_limit" | "signed_out", "limit": n}
-- Calling it yourself only uses up your own scans.
create or replace function public.use_receipt_scan()
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  s receipt_scan_settings;
  mine int;
  everyone int;
begin
  if me is null then
    return jsonb_build_object('allowed', false, 'reason', 'signed_out');
  end if;
  select * into s from receipt_scan_settings where id;
  if not found then
    s.per_user_per_day := 20;
    s.all_users_per_day := 200;
  end if;

  -- one at a time, so two scans at once can't both take the last place
  perform pg_advisory_xact_lock(hashtext('receipt_scans'));
  select coalesce(sum(count), 0) into everyone from receipt_scans where day = today;
  select coalesce(max(count), 0) into mine from receipt_scans where day = today and user_id = me;

  if mine >= s.per_user_per_day then
    return jsonb_build_object('allowed', false, 'reason', 'user_limit', 'limit', s.per_user_per_day);
  end if;
  if everyone >= s.all_users_per_day then
    return jsonb_build_object('allowed', false, 'reason', 'everyone_limit', 'limit', s.all_users_per_day);
  end if;

  insert into receipt_scans (user_id, day, count) values (me, today, 1)
    on conflict (user_id, day) do update set count = receipt_scans.count + 1;
  -- old days aren't needed
  delete from receipt_scans where day < today - 30;
  return jsonb_build_object('allowed', true, 'used', mine + 1, 'limit', s.per_user_per_day);
end;
$$;

revoke all on function public.use_receipt_scan() from public, anon;
grant execute on function public.use_receipt_scan() to authenticated;
