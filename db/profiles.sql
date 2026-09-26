-- TypeX — optional public.profiles table
--
-- Run AFTER db/schema.sql. This is an ADD-ON: the app works fine without it,
-- because it reads the display name from the Neon Auth user record.
--
-- Why add it when neon_auth.users already exists:
--   * neon_auth is Neon-managed and its columns can change between versions.
--     This table is yours and will not.
--   * It gives you a place to add app-specific fields later (avatar, bio,
--     preferences) without touching a managed table.
--   * You can join against it in normal SQL alongside results/challenge_progress.
--
-- The trigger below copies every signup into it automatically, so you never
-- write to it from the browser.

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  user_id        uuid        primary key,
  email          text        not null,
  username       text,
  email_verified boolean     not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists profiles_username_idx
  on public.profiles (lower(username));

-- ---------------------------------------------------------------------------
-- Sync trigger
-- ---------------------------------------------------------------------------
-- Written against to_jsonb(new) rather than named columns on purpose. Neon Auth
-- has shipped both `user_metadata` and `raw_user_meta_data`, and referenced a
-- missing column inside a plpgsql trigger is a runtime error that would break
-- every future signup. Reading the row as JSON works regardless of which shape
-- the installed version uses.

create or replace function public.sync_profile_from_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row      jsonb := to_jsonb(new);
  v_verified boolean;
begin
  v_verified := coalesce(
    (v_row ->> 'emailVerified')::boolean,
    (v_row ->> 'email_verified')::boolean,
    false
  );

  insert into public.profiles (user_id, email, username, email_verified, created_at)
  values (
    coalesce(v_row ->> 'id', v_row ->> 'user_id')::uuid,
    v_row ->> 'email',
    coalesce(
      v_row #>> '{user_metadata,name}',
      v_row #>> '{raw_user_meta_data,name}',
      v_row #>> '{user_metadata,username}',
      v_row #>> '{raw_user_meta_data,username}',
      v_row ->> 'name',
      split_part(coalesce(v_row ->> 'email', ''), '@', 1)
    ),
    v_verified,
    coalesce((v_row ->> 'createdAt')::timestamptz, now())
  )
  on conflict (user_id) do update
    set email          = excluded.email,
        username       = coalesce(excluded.username, public.profiles.username),
        email_verified = excluded.email_verified,
        updated_at     = now();

  return new;
end;
$$;

-- Neon Auth has shipped both `neon_auth.users` and `neon_auth.users_sync`
-- across versions, and writes to whichever its build uses. Attaching to only one
-- means the trigger silently never fires. This also has to be guarded: a bare
-- `drop trigger ... on neon_auth.users` errors out when that table is absent,
-- which is itself one of the reasons the sync appeared to do nothing.
do $$
declare
  v_table text;
begin
  foreach v_table in array array['neon_auth.users_sync', 'neon_auth.users'] loop
    if to_regclass(v_table) is not null then
      execute format('drop trigger if exists trg_sync_profile on %s', v_table);
      execute format('drop trigger if exists trg_sync_profile_sync on %s', v_table);
      execute format(
        'create trigger trg_sync_profile_sync
           after insert or update on %s
           for each row execute function public.sync_profile_from_auth_user()',
        v_table
      );
      raise notice 'profile sync trigger attached to %', v_table;
    end if;
  end loop;

  if to_regclass('neon_auth.users') is null and to_regclass('neon_auth.users_sync') is null then
    raise notice 'no neon_auth user table found -- relying on the app-side sync instead';
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- Grants + RLS
-- ---------------------------------------------------------------------------
-- A user may read their own profile, and may write only their own row. The
-- WITH CHECK clauses pin user_id to the caller's own id, so this cannot be used
-- to edit someone else's profile or to forge a new identity. The browser needs
-- insert/update as a self-heal path: if the trigger above did not fire for a
-- given signup, the app writes its own row on sign-in.

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant usage on schema public to authenticated;
    grant select, insert, update on public.profiles to authenticated;
  else
    raise notice 'role "authenticated" not found -- enable the Data API first, then re-run';
  end if;
end
$$;

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid() = user_id));

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid() = user_id));

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid() = user_id))
  with check ((select auth.uid() = user_id));

-- ---------------------------------------------------------------------------
-- Backfill + verify
-- ---------------------------------------------------------------------------
-- The trigger only fires on future signups, so copy across anyone who already
-- registered. Reads from whichever auth table exists. Safe to re-run, and worth
-- re-running after any auth change.

do $$
declare
  v_src text;
begin
  v_src := coalesce(
    (select to_regclass('neon_auth.users_sync')::text),
    (select to_regclass('neon_auth.users')::text)
  );

  if v_src is null then
    raise notice 'no neon_auth user table found -- nothing to backfill';
    return;
  end if;

  execute format($f$
    insert into public.profiles (user_id, email, username, email_verified, created_at)
    select
      coalesce(t ->> 'id', t ->> 'user_id')::uuid,
      t ->> 'email',
      coalesce(
        t #>> '{user_metadata,name}',
        t #>> '{raw_user_meta_data,name}',
        t #>> '{user_metadata,username}',
        t #>> '{raw_user_meta_data,username}',
        t ->> 'name',
        split_part(coalesce(t ->> 'email', ''), '@', 1)
      ),
      coalesce((t ->> 'emailVerified')::boolean, (t ->> 'email_verified')::boolean, false),
      coalesce((t ->> 'createdAt')::timestamptz, now())
    from (select to_jsonb(x) as t from %s x) s
    where t ->> 'email' is not null
    on conflict (user_id) do update
      set email          = excluded.email,
          username       = coalesce(excluded.username, public.profiles.username),
          email_verified = excluded.email_verified,
          updated_at     = now()
  $f$, v_src);

  raise notice 'backfilled public.profiles from %', v_src;
end
$$;

select user_id, email, username, email_verified, created_at
from public.profiles
order by created_at desc;
