-- Deleting an account that transfers used. Before, deleting the account a transfer came FROM failed
-- (every transfer had to have a "from" account), and deleting the account it went TO quietly turned
-- the transfer into ordinary spending. Now the transaction is kept and still counts as a transfer:
--
--   * "from" account deleted: the transfer keeps its "to" account (shown as "Deleted account → ASB"),
--     so that account's balance doesn't change
--   * "to" account deleted: it stays a transfer out of the "from" account, filed under your
--     "Own Account Transfer" category (added for you if you have no transfer category)
--
-- Run once in the Supabase SQL Editor, after 20261208_same_owner_links.sql. Running it again is harmless.

-- a transfer can't go from an account to itself; either side may be a deleted account
alter table transactions drop constraint if exists transactions_transfer_check;
alter table transactions add constraint transactions_transfer_check
  check (account_id is null or to_account_id is null or account_id <> to_account_id);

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
