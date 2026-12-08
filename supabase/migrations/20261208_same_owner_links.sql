-- Links stay within one person's records. A transaction, recurring item, budget or rule can only
-- point at a category, account or savings goal that belongs to the same user.
--
-- Row-level security already stops anyone reading or changing another person's rows, but a plain
-- foreign key only checks that the linked id exists: someone calling the API directly could link
-- their own transaction to another person's category id. Each link below now checks the pair
-- (id, user_id), so the database refuses that, whatever the app does.
--
-- Needs Postgres 15 or newer (every current Supabase project). Run once in the Supabase SQL Editor,
-- after the earlier migrations. Running it again is harmless.

do $$
begin
  if current_setting('server_version_num')::int < 150000 then
    raise exception 'This migration needs Postgres 15 or newer (Supabase: Project Settings -> Infrastructure).';
  end if;
end $$;

-- 1. Clear any link to someone else's record. The app never makes these, so normally nothing changes.
update transactions t set to_account_id = null
  where to_account_id is not null and not exists (select 1 from accounts a where a.id = t.to_account_id and a.user_id = t.user_id);
update transactions t set account_id = null, to_account_id = null  -- a transfer needs a "from" account
  where account_id is not null and not exists (select 1 from accounts a where a.id = t.account_id and a.user_id = t.user_id);
update transactions t set category_id = null
  where category_id is not null and not exists (select 1 from categories c where c.id = t.category_id and c.user_id = t.user_id);
update transactions t set goal_id = null
  where goal_id is not null and not exists (select 1 from savings_goals g where g.id = t.goal_id and g.user_id = t.user_id);
update recurring_transactions r set category_id = null
  where category_id is not null and not exists (select 1 from categories c where c.id = r.category_id and c.user_id = r.user_id);
update recurring_transactions r set account_id = null
  where account_id is not null and not exists (select 1 from accounts a where a.id = r.account_id and a.user_id = r.user_id);
update recurring_transactions r set goal_id = null
  where goal_id is not null and not exists (select 1 from savings_goals g where g.id = r.goal_id and g.user_id = r.user_id);
delete from category_rules r
  where not exists (select 1 from categories c where c.id = r.category_id and c.user_id = r.user_id);
delete from budgets b
  where not exists (select 1 from categories c where c.id = b.category_id and c.user_id = b.user_id);

-- 2. Drop the old id-only links (whatever they're named) so they can be replaced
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

-- 3. Let each linked table be referenced by (id, user_id)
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

-- 4. The new links. Deleting a category, account or goal still clears the link (only that column,
--    never user_id) or, for budgets and rules, removes them, as before.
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
