-- Audit-log integrity hardening (additive).
--
-- 1. New inserts are tied to the authenticated actor: actor_id defaults to
--    auth.uid() and the insert policy refuses any row that claims a different
--    actor. Existing rows keep a null actor_id so this migration is additive.
-- 2. Deletion stays available only for the justified 7-day retention cleanup
--    performed by the client. Live (unexpired) audit rows can no longer be
--    deleted by authenticated admins, so within the retention window the
--    history is append-only.

-- The column is added without a default so every pre-existing row is
-- guaranteed to keep actor_id = NULL. The default is installed afterwards and
-- applies only to rows inserted from now on.
alter table public.admin_audit_logs
  add column if not exists actor_id uuid
    references auth.users (id) on delete set null;

alter table public.admin_audit_logs
  alter column actor_id set default auth.uid();

comment on column public.admin_audit_logs.actor_id is
  'Authenticated Supabase user that inserted the entry; defaults to auth.uid().';

drop policy if exists "Admins insert audit logs" on public.admin_audit_logs;
create policy "Admins insert audit logs"
on public.admin_audit_logs for insert to authenticated
with check ((select public.is_admin()) and actor_id = auth.uid());

drop policy if exists "Admins delete expired audit logs" on public.admin_audit_logs;
create policy "Admins delete expired audit logs"
on public.admin_audit_logs for delete to authenticated
using (
  (select public.is_admin())
  and (expires_at <= now() or created_at <= now() - interval '7 days')
);
