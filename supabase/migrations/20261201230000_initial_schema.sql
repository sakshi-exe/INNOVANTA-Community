create type public.app_role as enum ('member', 'admin');
create type public.content_status as enum ('draft', 'published', 'archived');
create type public.event_registration_status as enum ('open', 'closed', 'coming_soon', 'completed');
create type public.application_status as enum (
  'submitted',
  'under_review',
  'accepted',
  'rejected',
  'withdrawn'
);
create type public.enquiry_status as enum ('new', 'in_progress', 'resolved', 'archived');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  role public.app_role not null default 'member',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 180),
  category text not null default 'Community',
  description text not null default '',
  calendar_date date not null,
  date_label text not null,
  start_time text not null default 'Time to be announced',
  format text not null default 'In-Person'
    check (format in ('In-Person', 'Online', 'Hybrid')),
  venue text not null default 'Venue to be announced',
  content_status public.content_status not null default 'draft',
  registration_status public.event_registration_status not null default 'coming_soon',
  registration_deadline text,
  registration_url text,
  registration_platform text,
  poster_tag text,
  poster_image text,
  media jsonb not null default '[]'::jsonb check (jsonb_typeof(media) = 'array'),
  highlights text[] not null default '{}',
  speakers text[] not null default '{}',
  collaborators text[] not null default '{}',
  communities text[] not null default '{}',
  outcomes text[] not null default '{}',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 180),
  description text not null default '',
  category text not null default 'To be confirmed',
  technologies text not null default '',
  project_url text,
  visual_url text,
  featured boolean not null default false,
  status public.content_status not null default 'draft',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 180),
  organization text not null default 'To be confirmed',
  category text not null default 'To be confirmed',
  description text not null default '',
  eligibility text not null default 'To be confirmed',
  deadline text not null default 'Not provided',
  application_url text,
  status text not null default 'pending'
    check (status in ('pending', 'open', 'closed')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.profiles (id) on delete cascade,
  opportunity_id uuid not null references public.opportunities (id) on delete restrict,
  status public.application_status not null default 'submitted',
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.contact_enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 160),
  email text not null check (char_length(email) <= 320),
  phone text check (phone is null or char_length(phone) <= 60),
  subject text not null check (char_length(subject) between 1 and 180),
  message text not null check (char_length(message) between 1 and 10000),
  status public.enquiry_status not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.collaboration_enquiries (
  id uuid primary key default gen_random_uuid(),
  organization text not null check (char_length(organization) between 1 and 180),
  name text not null check (char_length(name) between 1 and 160),
  email text not null check (char_length(email) <= 320),
  collaboration_type text not null check (char_length(collaboration_type) between 1 and 180),
  message text not null check (char_length(message) between 1 and 10000),
  status public.enquiry_status not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_role_idx on public.profiles (role);
create index events_public_date_idx on public.events (calendar_date) where content_status = 'published';
create index events_status_date_idx on public.events (content_status, calendar_date);
create index projects_public_status_idx on public.projects (status, featured, created_at desc);
create index opportunities_status_deadline_idx on public.opportunities (status, created_at desc);
create index opportunities_category_idx on public.opportunities (category);
create index applications_applicant_status_idx on public.applications (applicant_id, status, created_at desc);
create index applications_opportunity_idx on public.applications (opportunity_id, created_at desc);
create index contact_enquiries_status_date_idx on public.contact_enquiries (status, created_at desc);
create index collaboration_enquiries_status_date_idx on public.collaboration_enquiries (status, created_at desc);

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger set_profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger set_events_updated_at
before update on public.events
for each row execute function public.set_updated_at();

create trigger set_projects_updated_at
before update on public.projects
for each row execute function public.set_updated_at();

create trigger set_opportunities_updated_at
before update on public.opportunities
for each row execute function public.set_updated_at();

create trigger set_applications_updated_at
before update on public.applications
for each row execute function public.set_updated_at();

create trigger set_contact_enquiries_updated_at
before update on public.contact_enquiries
for each row execute function public.set_updated_at();

create trigger set_collaboration_enquiries_updated_at
before update on public.collaboration_enquiries
for each row execute function public.set_updated_at();

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles as profile
    where profile.id = (select auth.uid())
      and profile.role = 'admin'::public.app_role
      and exists (
        select 1
        from auth.users as auth_user
        where auth_user.id = profile.id
          and auth_user.email_confirmed_at is not null
      )
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    'member'::public.app_role
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.projects enable row level security;
alter table public.opportunities enable row level security;
alter table public.applications enable row level security;
alter table public.contact_enquiries enable row level security;
alter table public.collaboration_enquiries enable row level security;

revoke all on table
  public.profiles,
  public.events,
  public.projects,
  public.opportunities,
  public.applications,
  public.contact_enquiries,
  public.collaboration_enquiries
from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;

grant select on public.events, public.projects, public.opportunities to anon, authenticated;
grant insert, update, delete on public.events, public.projects, public.opportunities to authenticated;

grant select, update, delete on public.applications to authenticated;
grant insert (applicant_id, opportunity_id, answers) on public.applications to authenticated;

grant insert (name, email, phone, subject, message)
  on public.contact_enquiries to anon, authenticated;
grant insert (organization, name, email, collaboration_type, message)
  on public.collaboration_enquiries to anon, authenticated;
grant select, update, delete on public.contact_enquiries, public.collaboration_enquiries
  to authenticated;

create policy "Users read their own profile"
on public.profiles for select to authenticated
using ((select auth.uid()) = id);

create policy "Admins read all profiles"
on public.profiles for select to authenticated
using ((select public.is_admin()));

create policy "Users update their own profile"
on public.profiles for update to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

create policy "Public read published events"
on public.events for select to anon, authenticated
using (content_status = 'published');

create policy "Admins manage events"
on public.events for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Public read published projects"
on public.projects for select to anon, authenticated
using (status = 'published');

create policy "Admins manage projects"
on public.projects for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Public read available opportunities"
on public.opportunities for select to anon, authenticated
using (status in ('pending', 'open', 'closed'));

create policy "Admins manage opportunities"
on public.opportunities for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Applicants read their own applications"
on public.applications for select to authenticated
using (applicant_id = (select auth.uid()) or (select public.is_admin()));

create policy "Members submit their own applications"
on public.applications for insert to authenticated
with check (
  applicant_id = (select auth.uid())
  and status = 'submitted'
  and exists (
    select 1
    from public.opportunities as opportunity
    where opportunity.id = opportunity_id
      and opportunity.status = 'open'
  )
);

create policy "Admins manage applications"
on public.applications for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Public submit contact enquiries"
on public.contact_enquiries for insert to anon, authenticated
with check (status = 'new');

create policy "Admins manage contact enquiries"
on public.contact_enquiries for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Public submit collaboration enquiries"
on public.collaboration_enquiries for insert to anon, authenticated
with check (status = 'new');

create policy "Admins manage collaboration enquiries"
on public.collaboration_enquiries for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'event-media',
  'event-media',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create policy "Public read event gallery media"
on storage.objects for select to anon, authenticated
using (bucket_id = 'event-media');

create policy "Admins upload event gallery media"
on storage.objects for insert to authenticated
with check (bucket_id = 'event-media' and (select public.is_admin()));

create policy "Admins update event gallery media"
on storage.objects for update to authenticated
using (bucket_id = 'event-media' and (select public.is_admin()))
with check (bucket_id = 'event-media' and (select public.is_admin()));

create policy "Admins delete event gallery media"
on storage.objects for delete to authenticated
using (bucket_id = 'event-media' and (select public.is_admin()));
