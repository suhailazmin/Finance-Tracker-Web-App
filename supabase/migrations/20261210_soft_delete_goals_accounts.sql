-- Deleting a savings goal or an account hides it instead of removing it, so Undo can bring it back
-- exactly as it was. Before this, a delete cleared goal_id / account_id / to_account_id on every
-- transaction and recurring item that used it (and the account trigger rewrote transfers into it),
-- and Undo only put the goal or account row back: a restored goal lost its linked progress and a
-- restored account lost the money that had moved through it.
--
-- Now the app sets deleted_at instead of deleting, and Undo clears it. Everything that pointed at
-- the goal or account keeps pointing at it, so transfers stay transfers and nothing is rewritten.
-- Hidden rows stay; they go when the user deletes their whole Monetra account.
--
-- Safe to run more than once. Run it on staging first, then on the live project when publishing.

alter table savings_goals add column if not exists deleted_at timestamptz;
alter table accounts add column if not exists deleted_at timestamptz;

-- An account name only has to be unique among accounts that aren't deleted, so "Maybank" can be
-- added again after the old "Maybank" was deleted.
alter table accounts drop constraint if exists accounts_user_id_name_key;
create unique index if not exists accounts_user_id_name_live_key
  on accounts (user_id, name) where deleted_at is null;
