-- Proposal only. This file is outside supabase/migrations and must not be applied without approval.
-- Public inserts expose a submission endpoint; add server-side rate limiting or CAPTCHA before launch.

create table public.project_submissions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  submission_type text not null check (
    submission_type in ('Collaboration', 'Prototype', 'Research', 'Open source')
  ),
  description text not null check (char_length(btrim(description)) between 1 and 5000),
  proposer_name text not null check (char_length(btrim(proposer_name)) between 1 and 120),
  proposer_email text not null check (
    char_length(btrim(proposer_email)) between 3 and 254
    and position('@' in proposer_email) > 1
  ),
  linkedin_url text check (
    linkedin_url is null or linkedin_url ~* '^https://(www\.)?linkedin\.com/'
  ),
  github_url text check (
    github_url is null or github_url ~* '^https://(www\.)?github\.com/'
  ),
  review_status text not null default 'pending' check (
    review_status in ('pending', 'approved', 'rejected', 'archived')
  ),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null
);

alter table public.project_submissions enable row level security;

revoke all on table public.project_submissions from public, anon, authenticated;
grant insert (
  title,
  submission_type,
  description,
  proposer_name,
  proposer_email,
  linkedin_url,
  github_url
) on table public.project_submissions to anon, authenticated;
grant select, update, delete on table public.project_submissions to authenticated;

create policy "Public can submit pending projects"
  on public.project_submissions
  for insert
  to anon, authenticated
  with check (
    review_status = 'pending'
    and reviewed_at is null
    and reviewed_by is null
  );

create policy "Admins can manage project submissions"
  on public.project_submissions
  for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
