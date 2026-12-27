-- Add inclusive occupation/profile category and optional referral_code storage
-- to public.event_registrations and persist them inside public.register_for_event().
-- Preserves all existing registrations, RLS policies, payment triggers, and check-in guards.

alter table public.event_registrations
  add column if not exists occupation text,
  add column if not exists referral_code text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'event_registrations_occupation_len_check'
      and conrelid = 'public.event_registrations'::regclass
  ) then
    alter table public.event_registrations
      add constraint event_registrations_occupation_len_check
      check (occupation is null or char_length(occupation) <= 80);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'event_registrations_referral_code_len_check'
      and conrelid = 'public.event_registrations'::regclass
  ) then
    alter table public.event_registrations
      add constraint event_registrations_referral_code_len_check
      check (referral_code is null or char_length(referral_code) <= 64);
  end if;
end
$$;

create index if not exists event_registrations_referral_code_idx
  on public.event_registrations (event_id, referral_code)
  where referral_code is not null;

create or replace function public.register_for_event(
  p_event_id uuid,
  p_name text,
  p_email text,
  p_interest text default null,
  p_details jsonb default '{}'::jsonb
)
returns public.event_registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  event_record public.events%rowtype;
  registration_record public.event_registrations%rowtype;
  details jsonb := coalesce(p_details, '{}'::jsonb);
  clean_occupation text := nullif(btrim(details->>'occupation'), '');
  clean_referral_code text := upper(nullif(btrim(details->>'referral_code'), ''));
begin
  if jsonb_typeof(details) <> 'object'
    or p_name is null
    or p_email is null
    or char_length(btrim(p_name)) not between 1 and 120
    or char_length(btrim(p_email)) not between 3 and 254
    or position('@' in btrim(p_email)) <= 1
    or (p_interest is not null and char_length(p_interest) > 500)
    or (clean_occupation is not null and char_length(clean_occupation) > 80)
    or (clean_referral_code is not null and char_length(clean_referral_code) > 64) then
    raise exception 'Registration details are invalid.';
  end if;

  if exists (select 1 from jsonb_each_text(details) item where char_length(item.value) > 500) then
    raise exception 'Registration details are invalid.';
  end if;

  select * into event_record
  from public.events
  where id = p_event_id
  for share;

  if not found or event_record.content_status <> 'published' or event_record.registration_status <> 'open' then
    raise exception 'This event is not open for registration.';
  end if;

  if coalesce(btrim(event_record.registration_url), '') not in ('', 'https://forms.gle/') then
    raise exception 'This event uses its official external registration link.';
  end if;

  insert into public.event_registrations (
    event_id,
    attendee_name,
    attendee_email,
    attendee_phone,
    occupation,
    college,
    city,
    course,
    academic_year,
    linkedin_url,
    interest,
    referral_source,
    referral_code
  ) values (
    p_event_id,
    btrim(p_name),
    lower(btrim(p_email)),
    nullif(btrim(details->>'phone'), ''),
    clean_occupation,
    nullif(btrim(details->>'college'), ''),
    nullif(btrim(details->>'city'), ''),
    nullif(btrim(details->>'course'), ''),
    nullif(btrim(details->>'academic_year'), ''),
    nullif(btrim(details->>'linkedin_url'), ''),
    nullif(btrim(p_interest), ''),
    nullif(btrim(details->>'referral_source'), ''),
    clean_referral_code
  ) returning * into registration_record;

  return registration_record;
exception when unique_violation then
  raise exception 'This email is already registered for this event.';
end;
$$;

revoke all on function public.register_for_event(uuid, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.register_for_event(uuid, text, text, text, jsonb) to service_role;
