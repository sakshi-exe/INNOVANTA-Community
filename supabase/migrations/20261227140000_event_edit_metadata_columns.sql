-- Additive event metadata columns for Admin Event Editing.
-- Preserves existing events, RLS policies, event_registrations, payments, tickets, and certificates.

alter table public.events
  add column if not exists short_description text,
  add column if not exists end_time text,
  add column if not exists location text,
  add column if not exists registration_opens_at text,
  add column if not exists capacity integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'events_short_description_len_check'
      and conrelid = 'public.events'::regclass
  ) then
    alter table public.events
      add constraint events_short_description_len_check
      check (short_description is null or char_length(short_description) <= 320);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'events_end_time_len_check'
      and conrelid = 'public.events'::regclass
  ) then
    alter table public.events
      add constraint events_end_time_len_check
      check (end_time is null or char_length(end_time) <= 80);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'events_location_len_check'
      and conrelid = 'public.events'::regclass
  ) then
    alter table public.events
      add constraint events_location_len_check
      check (location is null or char_length(location) <= 200);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'events_registration_opens_at_len_check'
      and conrelid = 'public.events'::regclass
  ) then
    alter table public.events
      add constraint events_registration_opens_at_len_check
      check (registration_opens_at is null or char_length(registration_opens_at) <= 80);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'events_capacity_positive_check'
      and conrelid = 'public.events'::regclass
  ) then
    alter table public.events
      add constraint events_capacity_positive_check
      check (capacity is null or capacity >= 1);
  end if;
end
$$;
