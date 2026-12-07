-- Shared 7-day admin change history visible to all admins, with automatic expiry cleanup.
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor text not null check (char_length(btrim(actor)) between 1 and 160),
  actor_email text check (actor_email is null or char_length(actor_email) <= 320),
  area text not null check (area in ('Events', 'Projects', 'Check-In', 'Club', 'Opportunities')),
  action text not null check (char_length(btrim(action)) between 1 and 500),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days')
);

create index if not exists admin_audit_logs_created_at_idx
  on public.admin_audit_logs (created_at desc);

create index if not exists admin_audit_logs_expires_at_idx
  on public.admin_audit_logs (expires_at);

alter table public.admin_audit_logs enable row level security;

revoke all on table public.admin_audit_logs from public, anon, authenticated;
grant select, insert, delete on table public.admin_audit_logs to authenticated;

drop policy if exists "Admins read audit logs" on public.admin_audit_logs;
create policy "Admins read audit logs"
on public.admin_audit_logs for select to authenticated
using ((select public.is_admin()));

drop policy if exists "Admins insert audit logs" on public.admin_audit_logs;
create policy "Admins insert audit logs"
on public.admin_audit_logs for insert to authenticated
with check ((select public.is_admin()));

drop policy if exists "Admins delete expired audit logs" on public.admin_audit_logs;
create policy "Admins delete expired audit logs"
on public.admin_audit_logs for delete to authenticated
using ((select public.is_admin()));
