-- Proposal only. This file is outside supabase/migrations and must not be applied without approval.
-- Public registration must go through the register-event Edge Function, which verifies Cloudflare
-- Turnstile server-side. Configure TURNSTILE_SECRET_KEY and TURNSTILE_ALLOWED_HOSTNAMES as
-- Supabase Function secrets. Never expose SUPABASE_SERVICE_ROLE_KEY in frontend code.

create type public.event_attendee_status as enum (
  'confirmed',
  'checked_in',
  'cancelled'
);

create table public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  attendee_name text not null check (char_length(btrim(attendee_name)) between 1 and 120),
  attendee_email text not null check (
    char_length(btrim(attendee_email)) between 3 and 254
    and position('@' in attendee_email) > 1
  ),
  interest text check (interest is null or char_length(interest) <= 500),
  ticket_code uuid not null unique default gen_random_uuid(),
  status public.event_attendee_status not null default 'confirmed',
  registered_at timestamptz not null default now(),
  checked_in_at timestamptz,
  checked_in_by uuid references public.profiles(id) on delete set null,
  check (
    (status = 'checked_in' and checked_in_at is not null)
    or (status <> 'checked_in' and checked_in_at is null)
  )
);

create unique index event_registrations_event_email_unique
  on public.event_registrations (event_id, lower(btrim(attendee_email)));

alter table public.event_registrations enable row level security;

revoke all on table public.event_registrations from public, anon, authenticated;
grant select, insert, update, delete on table public.event_registrations to authenticated;

create policy "Admins manage event registrations"
  on public.event_registrations
  for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create function public.register_for_event(
  p_event_id uuid,
  p_name text,
  p_email text,
  p_interest text default null
)
returns public.event_registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  event_record public.events%rowtype;
  registration_record public.event_registrations%rowtype;
begin
  if p_name is null
    or p_email is null
    or char_length(btrim(p_name)) not between 1 and 120
    or char_length(btrim(p_email)) not between 3 and 254
    or position('@' in btrim(p_email)) <= 1
    or (p_interest is not null and char_length(p_interest) > 500) then
    raise exception 'Registration details are invalid.';
  end if;

  select *
    into event_record
    from public.events
    where id = p_event_id
    for share;

  if not found
    or event_record.content_status <> 'published'
    or event_record.registration_status <> 'open' then
    raise exception 'This event is not open for registration.';
  end if;

  if coalesce(btrim(event_record.registration_url), '') not in ('', 'https://forms.gle/') then
    raise exception 'This event uses its official external registration link.';
  end if;

  insert into public.event_registrations (
    event_id,
    attendee_name,
    attendee_email,
    interest
  )
  values (
    p_event_id,
    btrim(p_name),
    lower(btrim(p_email)),
    nullif(btrim(p_interest), '')
  )
  returning * into registration_record;

  return registration_record;
exception
  when unique_violation then
    raise exception 'This email is already registered for this event.';
end;
$$;

revoke all on function public.register_for_event(uuid, text, text, text) from public;
revoke all on function public.register_for_event(uuid, text, text, text) from anon, authenticated;
grant execute on function public.register_for_event(uuid, text, text, text) to service_role;

create function public.check_in_event_attendee(p_ticket_code uuid)
returns public.event_registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  registration_record public.event_registrations%rowtype;
begin
  if not (select public.is_admin()) then
    raise exception 'Admin access is required to check in attendees.';
  end if;

  select *
    into registration_record
    from public.event_registrations
    where ticket_code = p_ticket_code
    for update;

  if not found then
    raise exception 'No attendee was found for this ticket.';
  end if;

  if registration_record.status = 'cancelled' then
    raise exception 'A cancelled registration cannot be checked in.';
  end if;

  if registration_record.status <> 'checked_in' then
    update public.event_registrations
      set status = 'checked_in',
          checked_in_at = now(),
          checked_in_by = (select auth.uid())
      where id = registration_record.id
      returning * into registration_record;
  end if;

  return registration_record;
end;
$$;

revoke all on function public.check_in_event_attendee(uuid) from public, anon;
grant execute on function public.check_in_event_attendee(uuid) to authenticated;

create function public.set_event_attendee_check_in(
  p_registration_id uuid,
  p_checked_in boolean
)
returns public.event_registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  registration_record public.event_registrations%rowtype;
begin
  if not (select public.is_admin()) then
    raise exception 'Admin access is required to update attendee check-in.';
  end if;

  update public.event_registrations
    set status = case
          when p_checked_in then 'checked_in'::public.event_attendee_status
          else 'confirmed'::public.event_attendee_status
        end,
        checked_in_at = case when p_checked_in then now() else null end,
        checked_in_by = case when p_checked_in then (select auth.uid()) else null end
    where id = p_registration_id
      and status <> 'cancelled'
    returning * into registration_record;

  if not found then
    raise exception 'The attendee was not found or the registration was cancelled.';
  end if;

  return registration_record;
end;
$$;

revoke all on function public.set_event_attendee_check_in(uuid, boolean) from public, anon;
grant execute on function public.set_event_attendee_check_in(uuid, boolean) to authenticated;
