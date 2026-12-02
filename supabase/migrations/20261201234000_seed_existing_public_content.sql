insert into public.projects (
  id, title, description, category, technologies, featured, status
) values (
  '00000000-0000-4000-8000-000000000201',
  'Featured project spotlight',
  'A verified project description will appear here when a community submission is ready to share.',
  'To be confirmed',
  'To be confirmed',
  true,
  'published'
)
on conflict (id) do nothing;

insert into public.opportunities (
  id, title, organization, category, description, eligibility, deadline, status
) values (
  '00000000-0000-4000-8000-000000000202',
  'Opportunity details coming soon',
  'To be confirmed',
  'To be confirmed',
  'A verified opportunity listing will appear here when details are shared by an organization or community member.',
  'To be confirmed',
  'Not provided',
  'pending'
)
on conflict (id) do nothing;
