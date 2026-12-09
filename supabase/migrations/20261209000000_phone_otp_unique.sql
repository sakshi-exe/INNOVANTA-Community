-- Enforce one verified E.164 phone number per account on public.profiles
-- and sync verified phone numbers from Supabase Auth (auth.users).

alter table public.profiles
  add column if not exists phone text,
  add column if not exists phone_verified_at timestamptz;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_phone_e164_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_phone_e164_check
      check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$');
  end if;
end
$$;

create unique index if not exists profiles_phone_unique_idx
  on public.profiles (phone)
  where phone is not null;

create or replace function public.normalize_e164_phone(raw_phone text)
returns text
language sql
immutable
as $$
  select case
    when raw_phone is null or btrim(raw_phone) = '' then null
    else '+' || regexp_replace(btrim(raw_phone), '[^0-9]', '', 'g')
  end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  verified_phone text;
begin
  if new.phone_confirmed_at is not null and new.phone is not null then
    verified_phone := public.normalize_e164_phone(new.phone);
  else
    verified_phone := null;
  end if;

  insert into public.profiles (id, email, full_name, role, phone, phone_verified_at)
  values (
    new.id,
    coalesce(new.email, ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    'member'::public.app_role,
    verified_phone,
    new.phone_confirmed_at
  )
  on conflict (id) do update
    set email = coalesce(excluded.email, public.profiles.email),
        phone = coalesce(excluded.phone, public.profiles.phone),
        phone_verified_at = coalesce(excluded.phone_verified_at, public.profiles.phone_verified_at);

  return new;
end;
$$;

create or replace function public.sync_verified_user_phone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  verified_phone text;
begin
  if new.phone_confirmed_at is not null and new.phone is not null then
    verified_phone := public.normalize_e164_phone(new.phone);

    update public.profiles
      set phone = verified_phone,
          phone_verified_at = new.phone_confirmed_at,
          updated_at = now()
      where id = new.id;
  end if;

  return new;
end;
$$;

revoke all on function public.sync_verified_user_phone() from public, anon, authenticated;

drop trigger if exists on_auth_user_phone_updated on auth.users;
create trigger on_auth_user_phone_updated
after update of phone, phone_confirmed_at on auth.users
for each row execute function public.sync_verified_user_phone();
