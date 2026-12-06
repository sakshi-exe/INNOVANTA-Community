do $$
begin
  if to_regclass('public.profiles') is null then
    raise exception 'Dependency public.profiles is missing. Apply 20261201230000_initial_schema.sql first.';
  end if;
  if to_regprocedure('public.is_admin()') is null then
    raise exception 'Dependency public.is_admin() is missing. Apply 20261201230000_initial_schema.sql first.';
  end if;
  if to_regprocedure('public.set_updated_at()') is null then
    raise exception 'Dependency public.set_updated_at() is missing. Apply 20261201230000_initial_schema.sql first.';
  end if;
end;
$$;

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
grant select on public.community_members to authenticated;
grant insert, update, delete on public.community_members to authenticated;

drop policy if exists "Admins manage community members" on public.community_members;
create policy "Admins manage community members"
on public.community_members for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

do $$
begin
  if exists (
    select 1
    from public.community_members
    where btrim(email) <> ''
    group by lower(btrim(email))
    having count(*) > 1
  ) then
    raise exception 'Existing duplicate community member emails must be resolved before applying this migration.';
  end if;
  if exists (
    select 1
    from public.community_members
    where is_leader
    group by department
    having count(*) > 1
  ) then
    raise exception 'Existing teams with multiple leaders must be resolved before applying this migration.';
  end if;
end;
$$;

create unique index if not exists community_members_email_unique_idx
  on public.community_members (lower(btrim(email)))
  where btrim(email) <> '';

create unique index if not exists community_members_one_leader_per_team_idx
  on public.community_members (department)
  where is_leader;

create or replace view public.community_members_public
with (security_invoker = true)
as
select
  id,
  name,
  department,
  designation,
  is_leader,
  leadership_role,
  status,
  bio,
  skills,
  cohort,
  linkedin,
  created_at,
  updated_at
from public.community_members
where status <> 'Alumni';

revoke all on public.community_members_public from public, anon, authenticated;
grant select on public.community_members_public to anon, authenticated;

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

  if exists (
    select 1
    from jsonb_array_elements(p_members) as item
    where char_length(btrim(item ->> 'name')) not between 1 and 160
       or char_length(btrim(item ->> 'department')) not between 1 and 160
  ) then
    raise exception 'Every member must have a valid name and team.';
  end if;

  if (
    select count(*)
    from (
      select lower(btrim(item ->> 'email')) as email
      from jsonb_array_elements(p_members) as item
      where btrim(coalesce(item ->> 'email', '')) <> ''
      group by 1
      having count(*) > 1
    ) duplicates
  ) > 0 then
    raise exception 'Duplicate email addresses are not allowed.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_members) as item
    where not exists (
      select 1
      from public.community_teams as team
      where team.title = btrim(item ->> 'department')
    )
  ) then
    raise exception 'Every member team must exist in community_teams.';
  end if;

  if exists (
    select 1
    from (
      select btrim(item ->> 'department') as department
      from jsonb_array_elements(p_members) as item
      where coalesce((item ->> 'is_leader')::boolean, false)
      group by 1
      having count(*) > 1
    ) leaders
  ) then
    raise exception 'Only one leader is allowed per team.';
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

create or replace function public.merge_community_members(p_members jsonb)
returns setof public.community_members
language plpgsql
security invoker
set search_path = ''
as $$
declare
  item jsonb;
  matched public.community_members%rowtype;
  clean_email text;
begin
  if not (select public.is_admin()) then
    raise exception 'Administrator permissions are required to merge community members.';
  end if;
  if p_members is null or jsonb_typeof(p_members) <> 'array' then
    raise exception 'Community member payload must be a JSON array.';
  end if;

  for item in select * from jsonb_array_elements(p_members)
  loop
    if char_length(btrim(item ->> 'name')) not between 1 and 160
      or char_length(btrim(item ->> 'department')) not between 1 and 160 then
      raise exception 'Every member must have a valid name and team.';
    end if;
    if not exists (
      select 1 from public.community_teams
      where title = btrim(item ->> 'department')
    ) then
      raise exception 'Team "%" does not exist.', btrim(item ->> 'department');
    end if;

    clean_email := lower(btrim(coalesce(item ->> 'email', '')));
    select member.*
      into matched
    from public.community_members as member
    where (clean_email <> '' and lower(btrim(member.email)) = clean_email)
       or (
         clean_email = ''
         and lower(btrim(member.name)) = lower(btrim(item ->> 'name'))
         and member.department = btrim(item ->> 'department')
       )
    limit 1;

    if matched.id is not null then
      update public.community_members
      set name = btrim(item ->> 'name'),
          email = coalesce(clean_email, ''),
          department = btrim(item ->> 'department'),
          designation = coalesce(nullif(btrim(item ->> 'designation'), ''), 'Member'),
          is_leader = coalesce((item ->> 'is_leader')::boolean, false),
          leadership_role = nullif(btrim(item ->> 'leadership_role'), ''),
          status = case
            when coalesce(item ->> 'status', 'Active') in ('Active', 'Onboarding', 'Alumni')
              then item ->> 'status'
            else 'Active'
          end,
          bio = nullif(btrim(item ->> 'bio'), ''),
          skills = nullif(btrim(item ->> 'skills'), ''),
          cohort = nullif(btrim(item ->> 'cohort'), ''),
          linkedin = nullif(btrim(item ->> 'linkedin'), ''),
          phone = nullif(btrim(item ->> 'phone'), ''),
          extra_fields = case
            when jsonb_typeof(item -> 'extra_fields') = 'array' then item -> 'extra_fields'
            else '[]'::jsonb
          end
      where id = matched.id;
    else
      insert into public.community_members (
        name, email, department, designation, is_leader, leadership_role, status,
        bio, skills, cohort, linkedin, phone, extra_fields, created_by
      )
      values (
        btrim(item ->> 'name'),
        clean_email,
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
      );
    end if;
  end loop;

  return query select * from public.community_members order by created_at desc;
end;
$$;

revoke all on function public.merge_community_members(jsonb) from public, anon;
grant execute on function public.merge_community_members(jsonb) to authenticated;

create or replace function public.rename_community_team(
  p_team_id uuid,
  p_old_title text,
  p_new_title text,
  p_description text
)
returns setof public.community_teams
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'Administrator permissions are required to rename teams.';
  end if;
  if char_length(btrim(p_new_title)) not between 1 and 160 then
    raise exception 'Team name must contain 1 to 160 characters.';
  end if;
  if exists (
    select 1 from public.community_teams
    where lower(title) = lower(btrim(p_new_title)) and id <> p_team_id
  ) then
    raise exception 'Another team with that name already exists.';
  end if;

  update public.community_teams
  set title = btrim(p_new_title),
      description = coalesce(p_description, '')
  where id = p_team_id;

  if p_old_title <> btrim(p_new_title) then
    update public.community_members
    set department = btrim(p_new_title)
    where department = p_old_title;
  end if;

  return query select * from public.community_teams where id = p_team_id;
end;
$$;

revoke all on function public.rename_community_team(uuid, text, text, text) from public, anon;
grant execute on function public.rename_community_team(uuid, text, text, text) to authenticated;

create or replace function public.assign_community_team_leader(
  p_team_title text,
  p_member_id uuid
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'Administrator permissions are required to assign team leaders.';
  end if;
  if p_member_id is not null and not exists (
    select 1 from public.community_members
    where id = p_member_id and department = p_team_title
  ) then
    raise exception 'The selected leader must belong to the selected team.';
  end if;

  update public.community_members
  set is_leader = false
  where department = p_team_title;

  if p_member_id is not null then
    update public.community_members
    set is_leader = true
    where id = p_member_id;
  end if;
end;
$$;

revoke all on function public.assign_community_team_leader(text, uuid) from public, anon;
grant execute on function public.assign_community_team_leader(text, uuid) to authenticated;

create or replace function public.delete_community_team(
  p_team_id uuid,
  p_team_title text,
  p_reassign_to text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'Administrator permissions are required to delete teams.';
  end if;
  if p_reassign_to is not null then
    if not exists (
      select 1 from public.community_teams where title = p_reassign_to
    ) then
      raise exception 'Reassignment team does not exist.';
    end if;
    update public.community_members
    set department = p_reassign_to, is_leader = false
    where department = p_team_title;
  else
    delete from public.community_members where department = p_team_title;
  end if;

  delete from public.community_teams where id = p_team_id and title = p_team_title;
end;
$$;

revoke all on function public.delete_community_team(uuid, text, text) from public, anon;
grant execute on function public.delete_community_team(uuid, text, text) to authenticated;
