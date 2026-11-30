-- Accounts and balances: your bank accounts, e-wallets, cash and credit cards, each with an opening
-- balance, so Monetra can show what's in each one and your net worth.
--
--   * A transaction can say which account it's from (account_id).
--   * A transfer between two of your accounts is one transaction from account_id to to_account_id;
--     it isn't spending or income. Paying a credit card bill from your bank is such a transfer.
--   * Balance = opening balance + money in − money out, counting transactions from the opening date.
--     Credit cards hold a negative balance while you owe money on them.
--
-- Run once in the Supabase SQL Editor. Until then the Accounts page explains this step and the
-- rest of the app works as before.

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

-- a transfer goes from one account to a different one
alter table transactions drop constraint if exists transactions_transfer_check;
alter table transactions add constraint transactions_transfer_check
  check (to_account_id is null or (account_id is not null and account_id <> to_account_id));

-- recurring items can be paid from (or into) an account too
alter table recurring_transactions add column if not exists account_id uuid references accounts on delete set null;
