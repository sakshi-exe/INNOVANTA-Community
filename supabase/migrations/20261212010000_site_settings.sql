-- Shared site settings, newsletter subscribers, and project submissions for cross-user sync

create table if not exists public.site_settings (
  key text primary key check (char_length(btrim(key)) between 1 and 80),
  value jsonb not null default '{}'::jsonb,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

drop trigger if exists set_site_settings_updated_at on public.site_settings;
create trigger set_site_settings_updated_at
before update on public.site_settings
for each row execute function public.set_updated_at();

alter table public.site_settings enable row level security;

revoke all on table public.site_settings from public, anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;

drop policy if exists "Public read site settings" on public.site_settings;
create policy "Public read site settings"
on public.site_settings for select to anon, authenticated
using (true);

drop policy if exists "Admins manage site settings" on public.site_settings;
create policy "Admins manage site settings"
on public.site_settings for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(btrim(email)) between 3 and 320),
  source text not null default 'website' check (char_length(btrim(source)) between 1 and 80),
  created_at timestamptz not null default now()
);

create unique index if not exists newsletter_subscribers_email_unique_idx
  on public.newsletter_subscribers (lower(btrim(email)));

alter table public.newsletter_subscribers enable row level security;

revoke all on table public.newsletter_subscribers from public, anon, authenticated;
grant insert on public.newsletter_subscribers to anon, authenticated;
grant select, delete on public.newsletter_subscribers to authenticated;

drop policy if exists "Anyone can subscribe to newsletter" on public.newsletter_subscribers;
create policy "Anyone can subscribe to newsletter"
on public.newsletter_subscribers for insert to anon, authenticated
with check (char_length(btrim(email)) between 3 and 320);

drop policy if exists "Admins read newsletter subscribers" on public.newsletter_subscribers;
create policy "Admins read newsletter subscribers"
on public.newsletter_subscribers for select to authenticated
using ((select public.is_admin()));

drop policy if exists "Admins delete newsletter subscribers" on public.newsletter_subscribers;
create policy "Admins delete newsletter subscribers"
on public.newsletter_subscribers for delete to authenticated
using ((select public.is_admin()));

create table if not exists public.project_submissions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  kind text not null default 'Collaboration' check (kind in ('Collaboration', 'Prototype', 'Research', 'Open source')),
  summary text not null check (char_length(btrim(summary)) between 1 and 4000),
  proposer_name text not null check (char_length(btrim(proposer_name)) between 1 and 160),
  proposer_email text not null check (char_length(btrim(proposer_email)) between 3 and 320),
  linkedin text,
  github text,
  review_status text not null default 'Pending' check (review_status in ('Pending', 'Approved', 'Archived')),
  submitted_at timestamptz not null default now()
);

alter table public.project_submissions enable row level security;

revoke all on table public.project_submissions from public, anon, authenticated;
grant insert on public.project_submissions to anon, authenticated;
grant select, update, delete on public.project_submissions to authenticated;

drop policy if exists "Anyone can submit project proposal" on public.project_submissions;
create policy "Anyone can submit project proposal"
on public.project_submissions for insert to anon, authenticated
with check (char_length(btrim(title)) between 1 and 200);

drop policy if exists "Admins or owner read project submissions" on public.project_submissions;
create policy "Admins or owner read project submissions"
on public.project_submissions for select to authenticated
using (
  (select public.is_admin())
  or lower(btrim(proposer_email)) = lower(btrim(coalesce((select auth.jwt()) ->> 'email', '')))
);

drop policy if exists "Admins manage project submissions" on public.project_submissions;
create policy "Admins manage project submissions"
on public.project_submissions for update to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

drop policy if exists "Admins delete project submissions" on public.project_submissions;
create policy "Admins delete project submissions"
on public.project_submissions for delete to authenticated
using ((select public.is_admin()));
