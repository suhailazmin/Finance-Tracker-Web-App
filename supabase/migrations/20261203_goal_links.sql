-- Savings transfers that count towards a goal: a transaction (or recurring item) can name the
-- savings goal it's for. A goal's progress is then what you entered by hand plus its linked
-- transfers (money put in counts up, money taken back out counts down), so editing, deleting or
-- undoing a transfer keeps the goal right without updating it twice.
--
-- Run once in the Supabase SQL Editor. Until then goals work as before (updated by hand).

alter table transactions add column if not exists goal_id uuid references savings_goals on delete set null;
alter table recurring_transactions add column if not exists goal_id uuid references savings_goals on delete set null;
create index if not exists transactions_goal_idx on transactions (goal_id) where goal_id is not null;
