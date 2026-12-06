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

insert into public.community_teams (title, description, sort_order)
values
  ('Technology & AI', 'Explore software, emerging technologies, and AI.', 0),
  ('Innovation & Projects', 'Shape questions into prototypes and projects.', 1),
  ('Research & Knowledge', 'Explore research and share practical knowledge.', 2),
  ('Entrepreneurship & Startup', 'Explore venture building and problem discovery.', 3),
  ('Events & Community', 'Create welcoming spaces for learning and exchange.', 4),
  ('Media & Creative', 'Create visual storytelling and editorial design.', 5),
  ('Partnerships & Outreach', 'Connect student talent with mentors and partners.', 6),
  ('Marketing & Communications', 'Shape community messaging and announcements.', 7),
  ('HR / People & Culture', 'Support member experience and team health.', 8),
  ('Operations & Administration', 'Coordinate logistics and internal workflows.', 9)
on conflict do nothing;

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

do $$
begin
  if exists (
    select 1
    from public.community_teams
    group by lower(btrim(title))
    having count(*) > 1
  ) then
    raise exception 'Existing community teams have duplicate names ignoring case or whitespace.';
  end if;
  if exists (
    select 1
    from public.community_members
    where btrim(email) = ''
    group by lower(btrim(name)), lower(btrim(department))
    having count(*) > 1
  ) then
    raise exception 'Existing members with blank email have duplicate names in the same team.';
  end if;
  if exists (
    select 1
    from public.community_members as member
    where not exists (
      select 1 from public.community_teams as team
      where team.title = member.department
    )
  ) then
    raise exception 'Existing community members reference teams that do not exist.';
  end if;
end;
$$;

create unique index if not exists community_teams_title_normalized_unique_idx
  on public.community_teams (lower(btrim(title)));

create unique index if not exists community_members_name_team_without_email_unique_idx
  on public.community_members (lower(btrim(name)), lower(btrim(department)))
  where btrim(email) = '';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'community_members_department_fkey'
      and conrelid = 'public.community_members'::regclass
  ) then
    alter table public.community_members
      add constraint community_members_department_fkey
      foreign key (department) references public.community_teams (title)
      on update cascade on delete restrict;
  end if;
end;
$$;

create unique index if not exists community_members_one_leader_per_team_idx
  on public.community_members (department)
  where is_leader;

-- Owner privileges allow anon to read only this explicit allowlist, not the base table.
create or replace view public.community_members_public
with (security_barrier = true, security_invoker = false)
as
select
  id,
  name,
  department,
  designation,
  is_leader,
  leadership_role,
  status
from public.community_members
where status <> 'Alumni';

alter view public.community_members_public owner to postgres;
revoke all on public.community_members_public from public, anon, authenticated;
grant select on public.community_members_public to anon, authenticated;

create or replace function public.validate_community_members_payload(p_members jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'Administrator permissions are required to validate community member imports.';
  end if;
  if p_members is null or jsonb_typeof(p_members) <> 'array' then
    raise exception 'Community member payload must be a JSON array.';
  end if;
  if octet_length(p_members::text) > 5242880 then
    raise exception 'Community member payload exceeds the 5 MB limit.';
  end if;
  if jsonb_array_length(p_members) > 5000 then
    raise exception 'Community member payload exceeds the 5,000-row limit.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_members) as entries(item)
    where jsonb_typeof(item) <> 'object'
  ) then
    raise exception 'Every community member must be a JSON object.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_members) as entries(item)
    where coalesce(jsonb_typeof(item -> 'name'), 'missing') <> 'string'
       or coalesce(jsonb_typeof(item -> 'department'), 'missing') <> 'string'
       or coalesce(jsonb_typeof(item -> 'email'), 'missing')
          not in ('string', 'null', 'missing')
       or coalesce(jsonb_typeof(item -> 'designation'), 'missing')
          not in ('string', 'null', 'missing')
       or coalesce(jsonb_typeof(item -> 'leadership_role'), 'missing')
          not in ('string', 'null', 'missing')
       or coalesce(jsonb_typeof(item -> 'bio'), 'missing')
          not in ('string', 'null', 'missing')
       or coalesce(jsonb_typeof(item -> 'skills'), 'missing')
          not in ('string', 'null', 'missing')
       or coalesce(jsonb_typeof(item -> 'cohort'), 'missing')
          not in ('string', 'null', 'missing')
       or coalesce(jsonb_typeof(item -> 'linkedin'), 'missing')
          not in ('string', 'null', 'missing')
       or coalesce(jsonb_typeof(item -> 'phone'), 'missing')
          not in ('string', 'null', 'missing')
       or char_length(btrim(item ->> 'name')) not between 1 and 160
       or char_length(btrim(item ->> 'department')) not between 1 and 160
       or char_length(coalesce(item ->> 'email', '')) > 320
       or (
         btrim(coalesce(item ->> 'email', '')) <> ''
         and btrim(item ->> 'email') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
       )
       or char_length(coalesce(item ->> 'designation', '')) > 160
       or char_length(coalesce(item ->> 'leadership_role', '')) > 160
       or char_length(coalesce(item ->> 'bio', '')) > 1000
       or char_length(coalesce(item ->> 'skills', '')) > 500
       or char_length(coalesce(item ->> 'cohort', '')) > 100
       or char_length(coalesce(item ->> 'linkedin', '')) > 500
       or (
         btrim(coalesce(item ->> 'linkedin', '')) <> ''
         and btrim(item ->> 'linkedin') !~* '^https?://[^[:space:]]+$'
       )
       or char_length(coalesce(item ->> 'phone', '')) > 60
       or coalesce(jsonb_typeof(item -> 'is_leader'), 'missing')
          not in ('boolean', 'null', 'missing')
       or coalesce(jsonb_typeof(item -> 'status'), 'missing')
          not in ('string', 'null', 'missing')
       or coalesce(item ->> 'status', 'Active') not in ('Active', 'Onboarding', 'Alumni')
       or coalesce(jsonb_typeof(item -> 'extra_fields'), 'missing')
          not in ('array', 'null', 'missing')
       or jsonb_array_length(
         case
           when jsonb_typeof(item -> 'extra_fields') = 'array'
             then item -> 'extra_fields'
           else '[]'::jsonb
         end
       ) > 50
       or exists (
         select 1
         from jsonb_array_elements(
           case
             when jsonb_typeof(item -> 'extra_fields') = 'array'
               then item -> 'extra_fields'
             else '[]'::jsonb
           end
         ) as fields(field)
         where jsonb_typeof(field) <> 'object'
            or coalesce(jsonb_typeof(field -> 'label'), 'missing') <> 'string'
            or coalesce(jsonb_typeof(field -> 'value'), 'missing') <> 'string'
            or char_length(btrim(field ->> 'label')) not between 1 and 80
            or char_length(field ->> 'value') > 500
       )
  ) then
    raise exception 'Community member payload contains invalid fields or values.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_members) as entries(item)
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
      select lower(btrim(item ->> 'email')) as email
      from jsonb_array_elements(p_members) as entries(item)
      where btrim(coalesce(item ->> 'email', '')) <> ''
      group by 1
      having count(*) > 1
    ) duplicates
  ) then
    raise exception 'Duplicate email addresses are not allowed.';
  end if;

  if exists (
    select 1
    from (
      select lower(btrim(item ->> 'name')) as name,
             lower(btrim(item ->> 'department')) as department
      from jsonb_array_elements(p_members) as entries(item)
      group by 1, 2
      having count(*) > 1
    ) duplicates
  ) then
    raise exception 'Duplicate member names within a team are not allowed in an import.';
  end if;

  if exists (
    select 1
    from (
      select btrim(item ->> 'department') as department
      from jsonb_array_elements(p_members) as entries(item)
      where coalesce((item ->> 'is_leader')::boolean, false)
      group by 1
      having count(*) > 1
    ) leaders
  ) then
    raise exception 'Only one leader is allowed per team.';
  end if;
end;
$$;

revoke all on function public.validate_community_members_payload(jsonb)
  from public, anon, authenticated;
grant execute on function public.validate_community_members_payload(jsonb)
  to authenticated;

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

  perform public.validate_community_members_payload(p_members);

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
        then coalesce(item ->> 'status', 'Active')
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
  from jsonb_array_elements(p_members) as entries(item)
  returning *;
end;
$$;

revoke all on function public.replace_community_members(jsonb)
  from public, anon, authenticated;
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
  perform public.validate_community_members_payload(p_members);

  update public.community_members as member
  set is_leader = false
  where member.department in (
    select distinct entries.item ->> 'department'
    from jsonb_array_elements(p_members) as entries(item)
    where coalesce((entries.item ->> 'is_leader')::boolean, false)
  );

  for item in
    select entries.item
    from jsonb_array_elements(p_members) as entries(item)
  loop
    clean_email := lower(btrim(coalesce(item ->> 'email', '')));
    select member.*
      into matched
    from public.community_members as member
    where (clean_email <> '' and lower(btrim(member.email)) = clean_email)
       or (
         lower(btrim(member.name)) = lower(btrim(item ->> 'name'))
         and member.department = btrim(item ->> 'department')
       )
    order by case
      when clean_email <> '' and lower(btrim(member.email)) = clean_email then 0
      else 1
    end
    limit 1;

    if matched.id is not null then
      update public.community_members
      set name = btrim(item ->> 'name'),
          email = coalesce(nullif(clean_email, ''), matched.email),
          department = btrim(item ->> 'department'),
          designation = coalesce(nullif(btrim(item ->> 'designation'), ''), 'Member'),
          is_leader = coalesce((item ->> 'is_leader')::boolean, false),
          leadership_role = coalesce(
            nullif(btrim(item ->> 'leadership_role'), ''),
            matched.leadership_role
          ),
          status = case
            when coalesce(item ->> 'status', 'Active') in ('Active', 'Onboarding', 'Alumni')
              then coalesce(item ->> 'status', 'Active')
            else 'Active'
          end,
          bio = coalesce(nullif(btrim(item ->> 'bio'), ''), matched.bio),
          skills = coalesce(nullif(btrim(item ->> 'skills'), ''), matched.skills),
          cohort = coalesce(nullif(btrim(item ->> 'cohort'), ''), matched.cohort),
          linkedin = coalesce(nullif(btrim(item ->> 'linkedin'), ''), matched.linkedin),
          phone = coalesce(nullif(btrim(item ->> 'phone'), ''), matched.phone),
          extra_fields = case
            when jsonb_typeof(item -> 'extra_fields') = 'array'
              and jsonb_array_length(item -> 'extra_fields') > 0
              then item -> 'extra_fields'
            else matched.extra_fields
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
            then coalesce(item ->> 'status', 'Active')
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

revoke all on function public.merge_community_members(jsonb)
  from public, anon, authenticated;
grant execute on function public.merge_community_members(jsonb) to authenticated;

create or replace function public.rename_community_team(
  p_team_id uuid,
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
  if char_length(coalesce(p_description, '')) > 1000 then
    raise exception 'Team description cannot exceed 1,000 characters.';
  end if;

  perform 1
  from public.community_teams as team
  where team.id = p_team_id
  for update;
  if not found then
    raise exception 'Community team was not found.';
  end if;

  if exists (
    select 1 from public.community_teams
    where lower(btrim(title)) = lower(btrim(p_new_title)) and id <> p_team_id
  ) then
    raise exception 'Another team with that name already exists.';
  end if;

  update public.community_teams
  set title = btrim(p_new_title),
      description = coalesce(p_description, '')
  where id = p_team_id;

  return query select * from public.community_teams where id = p_team_id;
end;
$$;

revoke all on function public.rename_community_team(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.rename_community_team(uuid, text, text) to authenticated;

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
  perform 1
  from public.community_teams as team
  where team.title = p_team_title
  for update;
  if not found then
    raise exception 'Community team was not found.';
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

revoke all on function public.assign_community_team_leader(text, uuid)
  from public, anon, authenticated;
grant execute on function public.assign_community_team_leader(text, uuid) to authenticated;

create or replace function public.delete_community_team(
  p_team_id uuid,
  p_reassign_to text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  team_title text;
begin
  if not (select public.is_admin()) then
    raise exception 'Administrator permissions are required to delete teams.';
  end if;
  select team.title
    into team_title
  from public.community_teams as team
  where team.id = p_team_id
  for update;
  if not found then
    raise exception 'Community team was not found.';
  end if;

  if p_reassign_to is null and exists (
    select 1
    from public.community_members
    where department = team_title
  ) then
    raise exception 'Move team members to another team before deleting this team.';
  end if;

  if p_reassign_to is not null then
    if not exists (
      select 1
      from public.community_teams
      where title = p_reassign_to and id <> p_team_id
    ) then
      raise exception 'Reassignment team does not exist.';
    end if;
    update public.community_members
    set department = p_reassign_to, is_leader = false
    where department = team_title;
  end if;

  delete from public.community_teams where id = p_team_id;
end;
$$;

revoke all on function public.delete_community_team(uuid, text)
  from public, anon, authenticated;
grant execute on function public.delete_community_team(uuid, text) to authenticated;

do $$
begin
  if to_regprocedure('public.rename_community_team(uuid,text,text,text)') is not null then
    execute 'revoke all on function public.rename_community_team(uuid, text, text, text) from public, anon, authenticated';
  end if;
  if to_regprocedure('public.delete_community_team(uuid,text,text)') is not null then
    execute 'revoke all on function public.delete_community_team(uuid, text, text) from public, anon, authenticated';
  end if;
end;
$$;
