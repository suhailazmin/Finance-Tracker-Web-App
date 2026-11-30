-- Bill and budget reminders sent as phone notifications.
--
--   push_subscriptions  one row per device that turned reminders on (Account page), with which
--                       reminders it wants
--   sent_reminders      what's been sent, so the daily job never sends the same reminder twice
--
-- The daily job (.github/workflows/reminders.yml → scripts/send-reminders.ts) reads these with the
-- service role key, which bypasses row-level security. People can only see and change their own rows.
--
-- Run once in the Supabase SQL Editor.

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
