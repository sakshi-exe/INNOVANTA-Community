-- Proposal only. This file is outside supabase/migrations and must not be applied without approval.
-- Requires public.profiles, public.is_admin(), and public.set_updated_at() from initial_schema.sql.

create table if not exists public.site_feature_flags (
  key text primary key check (
    key in (
      'introSplash',
      'blueprintCanvas',
      'globalSearch',
      'siteAssistant',
      'events',
      'eventGallery',
      'projects',
      'opportunities',
      'communityDirectory',
      'contactForms',
      'newsletter',
      'maintenanceMode'
    )
  ),
  enabled boolean not null,
  description text not null default '' check (char_length(description) <= 500),
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists set_site_feature_flags_updated_at on public.site_feature_flags;
create trigger set_site_feature_flags_updated_at
before update on public.site_feature_flags
for each row execute function public.set_updated_at();

alter table public.site_feature_flags enable row level security;

revoke all on table public.site_feature_flags from public, anon, authenticated;
grant select on table public.site_feature_flags to anon, authenticated;
grant insert, update, delete on table public.site_feature_flags to authenticated;

drop policy if exists "Public read site feature flags" on public.site_feature_flags;
create policy "Public read site feature flags"
  on public.site_feature_flags
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Admins manage site feature flags" on public.site_feature_flags;
create policy "Admins manage site feature flags"
  on public.site_feature_flags
  for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

insert into public.site_feature_flags (key, enabled, description)
values
  ('introSplash', true, 'Animated opening splash overlay on initial page load.'),
  ('blueprintCanvas', true, 'Interactive 3D/motion blueprint canvas background on hero & page headers.'),
  ('globalSearch', true, 'Quick-search modal across pages, events, projects, teams, and roles.'),
  ('siteAssistant', true, 'Floating INNOVANTA Guide Q&A assistant widget.'),
  ('events', true, 'Events calendar, event catalog, registration modal, and digital passes.'),
  ('eventGallery', true, 'Event photo & video gallery modal and admin media uploads.'),
  ('projects', true, 'Student project catalog and public project/idea submission modal.'),
  ('opportunities', true, 'Filterable fellowships, internships, and competition listings.'),
  ('communityDirectory', true, 'Live team-wise directory, recruitment pods, and community page.'),
  ('contactForms', true, 'Partnership and general enquiry forms with validation & rate limiting.'),
  ('newsletter', true, 'Community Dispatch email signup form in the site footer.'),
  ('maintenanceMode', false, 'Displays a global maintenance notice screen on public routes.')
on conflict (key) do nothing;

-- Optional: enable Supabase Realtime broadcasts for instant flag propagation:
-- alter publication supabase_realtime add table public.site_feature_flags;
