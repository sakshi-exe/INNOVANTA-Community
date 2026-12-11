-- INNOVANTA event registration expansion.
-- Public registration remains behind the register-event Edge Function / Turnstile.
-- Payment metadata is preparatory only; no payment collection is enabled.

create type public.event_attendee_status as enum ('confirmed', 'checked_in', 'cancelled');
create type public.event_payment_status as enum ('not_required', 'payment_pending', 'paid', 'failed', 'refunded');

alter table public.events
  add column registration_fields jsonb not null default
    '["full_name","email","phone","college","city","course","academic_year","linkedin_url","interest","referral_source"]'::jsonb
    check (jsonb_typeof(registration_fields) = 'array');

create table public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  attendee_name text not null check (char_length(btrim(attendee_name)) between 1 and 120),
  attendee_email text not null check (char_length(btrim(attendee_email)) between 3 and 254 and position('@' in attendee_email) > 1),
  attendee_phone text check (attendee_phone is null or char_length(attendee_phone) <= 30),
  college text check (college is null or char_length(college) <= 180),
  city text check (city is null or char_length(city) <= 120),
  course text check (course is null or char_length(course) <= 160),
  academic_year text check (academic_year is null or char_length(academic_year) <= 40),
  linkedin_url text check (linkedin_url is null or char_length(linkedin_url) <= 500),
  interest text check (interest is null or char_length(interest) <= 500),
  referral_source text check (referral_source is null or char_length(referral_source) <= 160),
  ticket_code uuid not null unique default gen_random_uuid(),
  status public.event_attendee_status not null default 'confirmed',
  payment_status public.event_payment_status not null default 'not_required',
  payment_provider text,
  payment_order_id text unique,
  payment_id text unique,
  amount_paise integer check (amount_paise is null or amount_paise >= 0),
  currency text not null default 'INR',
  paid_at timestamptz,
  registered_at timestamptz not null default now(),
  checked_in_at timestamptz,
  checked_in_by uuid references public.profiles(id) on delete set null,
  check ((status = 'checked_in' and checked_in_at is not null) or (status <> 'checked_in' and checked_in_at is null))
);

create unique index event_registrations_event_email_unique
  on public.event_registrations (event_id, lower(btrim(attendee_email)));
create index event_registrations_event_status_idx
  on public.event_registrations (event_id, status, registered_at desc);

alter table public.event_registrations enable row level security;
revoke all on table public.event_registrations from public, anon, authenticated;
grant select, insert, update, delete on table public.event_registrations to authenticated;

create policy "Admins manage event registrations"
  on public.event_registrations for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create function public.register_for_event(
  p_event_id uuid, p_name text, p_email text,
  p_interest text default null, p_details jsonb default '{}'::jsonb
)
returns public.event_registrations
language plpgsql security definer set search_path = ''
as $$
declare
  event_record public.events%rowtype;
  registration_record public.event_registrations%rowtype;
  details jsonb := coalesce(p_details, '{}'::jsonb);
begin
  if jsonb_typeof(details) <> 'object' or p_name is null or p_email is null
    or char_length(btrim(p_name)) not between 1 and 120
    or char_length(btrim(p_email)) not between 3 and 254
    or position('@' in btrim(p_email)) <= 1
    or (p_interest is not null and char_length(p_interest) > 500) then
    raise exception 'Registration details are invalid.';
  end if;
  if exists (select 1 from jsonb_each_text(details) item where char_length(item.value) > 500) then
    raise exception 'Registration details are invalid.';
  end if;

  select * into event_record from public.events where id = p_event_id for share;
  if not found or event_record.content_status <> 'published' or event_record.registration_status <> 'open' then
    raise exception 'This event is not open for registration.';
  end if;
  if coalesce(btrim(event_record.registration_url), '') not in ('', 'https://forms.gle/') then
    raise exception 'This event uses its official external registration link.';
  end if;

  insert into public.event_registrations (
    event_id, attendee_name, attendee_email, attendee_phone, college, city,
    course, academic_year, linkedin_url, interest, referral_source
  ) values (
    p_event_id, btrim(p_name), lower(btrim(p_email)),
    nullif(btrim(details->>'phone'), ''), nullif(btrim(details->>'college'), ''),
    nullif(btrim(details->>'city'), ''), nullif(btrim(details->>'course'), ''),
    nullif(btrim(details->>'academic_year'), ''), nullif(btrim(details->>'linkedin_url'), ''),
    nullif(btrim(p_interest), ''), nullif(btrim(details->>'referral_source'), '')
  ) returning * into registration_record;
  return registration_record;
exception when unique_violation then
  raise exception 'This email is already registered for this event.';
end;
$$;

revoke all on function public.register_for_event(uuid, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.register_for_event(uuid, text, text, text, jsonb) to service_role;

create function public.check_in_event_attendee(p_ticket_code uuid)
returns public.event_registrations
language plpgsql security definer set search_path = ''
as $$
declare registration_record public.event_registrations%rowtype;
begin
  if not (select public.is_admin()) then raise exception 'Admin access is required to check in attendees.'; end if;
  select * into registration_record from public.event_registrations where ticket_code = p_ticket_code for update;
  if not found then raise exception 'No attendee was found for this ticket.'; end if;
  if registration_record.status = 'cancelled' then raise exception 'A cancelled registration cannot be checked in.'; end if;
  if registration_record.status <> 'checked_in' then
    update public.event_registrations set status = 'checked_in', checked_in_at = now(), checked_in_by = (select auth.uid())
    where id = registration_record.id returning * into registration_record;
  end if;
  return registration_record;
end;
$$;
revoke all on function public.check_in_event_attendee(uuid) from public, anon;
grant execute on function public.check_in_event_attendee(uuid) to authenticated;

create function public.set_event_attendee_check_in(p_registration_id uuid, p_checked_in boolean)
returns public.event_registrations
language plpgsql security definer set search_path = ''
as $$
declare registration_record public.event_registrations%rowtype;
begin
  if not (select public.is_admin()) then raise exception 'Admin access is required to update attendee check-in.'; end if;
  update public.event_registrations
    set status = case when p_checked_in then 'checked_in'::public.event_attendee_status else 'confirmed'::public.event_attendee_status end,
        checked_in_at = case when p_checked_in then now() else null end,
        checked_in_by = case when p_checked_in then (select auth.uid()) else null end
    where id = p_registration_id and status <> 'cancelled'
    returning * into registration_record;
  if not found then raise exception 'The attendee was not found or the registration was cancelled.'; end if;
  return registration_record;
end;
$$;
revoke all on function public.set_event_attendee_check_in(uuid, boolean) from public, anon;
grant execute on function public.set_event_attendee_check_in(uuid, boolean) to authenticated;
