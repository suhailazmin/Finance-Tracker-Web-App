-- Each statement import gets its own id, saved on every transaction it adds. Past imports then
-- groups by that id, and removing an import deletes exactly its own transactions, even when two
-- statements from the same bank were imported a minute apart.
--
-- Run once in the Supabase SQL Editor. Until then imports work as before: Past imports groups
-- them by time, and two imports from one bank close together can show (and be removed) as one.
-- Imports made before this runs keep no id and are grouped by time as before.

alter table transactions add column if not exists import_batch_id uuid;
create index if not exists transactions_import_batch_idx on transactions (user_id, import_batch_id) where import_batch_id is not null;
