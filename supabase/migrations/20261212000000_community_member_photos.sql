-- Add photo_url to community_members and expose it on community_members_public
alter table public.community_members
  add column if not exists photo_url text;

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
  status,
  photo_url
from public.community_members
where status <> 'Alumni';

alter view public.community_members_public owner to postgres;
revoke all on public.community_members_public from public, anon, authenticated;
grant select on public.community_members_public to anon, authenticated;
