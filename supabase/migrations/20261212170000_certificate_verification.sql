-- Public certificate verification: disclose only the minimum details needed to validate a certificate.
-- The unguessable ticket UUID is used as the certificate UID. Only checked-in attendees qualify.
create or replace function public.verify_certificate(p_uid uuid)
returns table (
  certificate_uid uuid,
  attendee_name text,
  event_name text,
  event_date text,
  verified_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.ticket_code,
    r.attendee_name,
    e.name,
    coalesce(e.date_label, e.calendar_date::text),
    r.checked_in_at
  from public.event_registrations r
  join public.events e on e.id = r.event_id
  where r.ticket_code = p_uid
    and r.status = 'checked_in'
  limit 1;
$$;

revoke all on function public.verify_certificate(uuid) from public;
grant execute on function public.verify_certificate(uuid) to anon, authenticated;
