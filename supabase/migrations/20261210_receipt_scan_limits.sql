-- Daily limits on receipt scanning, so nobody can run up the Anthropic bill: each scan the
-- Vercel function (api/scan-receipt.ts) sends to Claude is counted here first.
--   * per user per day (default 20)
--   * for everyone together per day (default 200): sign-ups are open, so this stops one person
--     with many accounts
-- Days run midnight to midnight, Malaysia time. Change the limits in the Table Editor
-- (receipt_scan_settings); the app can't read or change them.
--
-- Until this has run, the function refuses to scan rather than scan without limits.
-- Safe to run more than once. Run it on staging first, then on the live project when publishing.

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
