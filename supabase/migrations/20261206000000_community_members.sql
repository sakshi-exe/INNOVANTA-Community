create table if not exists public.community_teams (
  id uuid primary key default gen_random_uuid(),
  title text not null unique check (char_length(btrim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 1000),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists set_community_teams_updated_at on public.community_teams;
create trigger set_community_teams_updated_at
before update on public.community_teams
for each row execute function public.set_updated_at();

alter table public.community_teams enable row level security;

revoke all on table public.community_teams from public, anon, authenticated;
grant select on public.community_teams to anon, authenticated;
grant insert, update, delete on public.community_teams to authenticated;

drop policy if exists "Public read community teams" on public.community_teams;
create policy "Public read community teams"
on public.community_teams for select to anon, authenticated
using (true);

drop policy if exists "Admins manage community teams" on public.community_teams;
create policy "Admins manage community teams"
on public.community_teams for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create table if not exists public.community_members (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 160),
  email text not null default '' check (char_length(email) <= 320),
  department text not null check (char_length(btrim(department)) between 1 and 160),
  designation text not null default 'Member' check (char_length(btrim(designation)) between 1 and 160),
  is_leader boolean not null default false,
  leadership_role text,
  status text not null default 'Active' check (status in ('Active', 'Onboarding', 'Alumni')),
  bio text,
  skills text,
  cohort text,
  linkedin text,
  phone text,
  extra_fields jsonb not null default '[]'::jsonb check (jsonb_typeof(extra_fields) = 'array'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists community_members_status_name_idx
  on public.community_members (status, name);

create index if not exists community_members_department_idx
  on public.community_members (department);

drop trigger if exists set_community_members_updated_at on public.community_members;
create trigger set_community_members_updated_at
before update on public.community_members
for each row execute function public.set_updated_at();

alter table public.community_members enable row level security;

revoke all on table public.community_members from public, anon, authenticated;
grant select on public.community_members to anon, authenticated;
grant insert, update, delete on public.community_members to authenticated;

drop policy if exists "Public read active community members" on public.community_members;
create policy "Public read active community members"
on public.community_members for select to anon, authenticated
using (status <> 'Alumni');

drop policy if exists "Admins manage community members" on public.community_members;
create policy "Admins manage community members"
on public.community_members for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create or replace function public.replace_community_members(p_members jsonb)
returns setof public.community_members
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'Administrator permissions are required to replace community members.';
  end if;

  if p_members is null or jsonb_typeof(p_members) <> 'array' then
    raise exception 'Community member payload must be a JSON array.';
  end if;

  delete from public.community_members;

  return query
  insert into public.community_members (
    name,
    email,
    department,
    designation,
    is_leader,
    leadership_role,
    status,
    bio,
    skills,
    cohort,
    linkedin,
    phone,
    extra_fields,
    created_by
  )
  select
    btrim(item ->> 'name'),
    coalesce(btrim(item ->> 'email'), ''),
    btrim(item ->> 'department'),
    coalesce(nullif(btrim(item ->> 'designation'), ''), 'Member'),
    coalesce((item ->> 'is_leader')::boolean, false),
    nullif(btrim(item ->> 'leadership_role'), ''),
    case
      when coalesce(item ->> 'status', 'Active') in ('Active', 'Onboarding', 'Alumni')
        then item ->> 'status'
      else 'Active'
    end,
    nullif(btrim(item ->> 'bio'), ''),
    nullif(btrim(item ->> 'skills'), ''),
    nullif(btrim(item ->> 'cohort'), ''),
    nullif(btrim(item ->> 'linkedin'), ''),
    nullif(btrim(item ->> 'phone'), ''),
    case
      when jsonb_typeof(item -> 'extra_fields') = 'array' then item -> 'extra_fields'
      else '[]'::jsonb
    end,
    (select auth.uid())
  from jsonb_array_elements(p_members) as item
  returning *;
end;
$$;

revoke all on function public.replace_community_members(jsonb) from public, anon;
grant execute on function public.replace_community_members(jsonb) to authenticated;
