-- INNOVANTA Digital Participation Certificate System
-- Issues cryptographically verifiable, single-per-registration participation certificates
-- strictly after verified event check-in.

-- 1. Persistent certificate ledger
create table if not exists public.event_certificates (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references public.event_registrations (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  attendee_user_id uuid references auth.users (id) on delete set null,
  participant_name text not null,
  participant_email text not null,
  event_title text not null,
  event_date text not null,
  certificate_number text not null unique,
  verification_token text not null unique,
  issued_at timestamptz not null default now(),
  issued_by uuid references public.profiles (id) on delete set null,
  status text not null default 'issued' check (status in ('issued', 'revoked')),
  revoked_at timestamptz,
  revoked_by uuid references public.profiles (id) on delete set null,
  revoked_reason text,
  reissued_at timestamptz,
  reissued_by uuid references public.profiles (id) on delete set null,
  constraint event_certificates_registration_unique unique (registration_id),
  constraint event_certificates_reg_event_unique unique (registration_id, event_id),
  constraint event_certificates_revoke_consistency check (
    (status = 'revoked' and revoked_at is not null)
    or (status = 'issued' and revoked_at is null)
  )
);

create index if not exists event_certificates_token_idx
  on public.event_certificates (verification_token);

create index if not exists event_certificates_email_idx
  on public.event_certificates (lower(btrim(participant_email)));

create index if not exists event_certificates_user_idx
  on public.event_certificates (attendee_user_id)
  where attendee_user_id is not null;

create index if not exists event_certificates_event_issued_idx
  on public.event_certificates (event_id, issued_at desc);

alter table public.event_certificates enable row level security;
revoke all on table public.event_certificates from public, anon, authenticated;
grant select on table public.event_certificates to authenticated;

drop policy if exists "Admins read all certificates" on public.event_certificates;
create policy "Admins read all certificates"
  on public.event_certificates for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "Attendees read own certificates" on public.event_certificates;
create policy "Attendees read own certificates"
  on public.event_certificates for select to authenticated
  using (
    (attendee_user_id is not null and attendee_user_id = (select auth.uid()))
    or exists (
      select 1
      from auth.users as auth_user
      where auth_user.id = (select auth.uid())
        and auth_user.email_confirmed_at is not null
        and auth_user.email is not null
        and lower(btrim(participant_email)) = lower(btrim(auth_user.email))
    )
  );

-- 2. Internal atomic & idempotent issuance helper (NEVER directly callable by clients)
create or replace function public.issue_certificate_for_checked_in_registration(
  p_registration_id uuid,
  p_issued_by uuid default null
)
returns public.event_certificates
language plpgsql
security definer
set search_path = ''
as $$
declare
  reg_record public.event_registrations%rowtype;
  ev_name text;
  ev_date text;
  matched_user_id uuid;
  valid_issuer_id uuid;
  cert_record public.event_certificates%rowtype;
  generated_number text;
  generated_token text;
begin
  if p_registration_id is null then
    raise exception 'Registration ID is required for certificate issuance.';
  end if;

  select *
  into reg_record
  from public.event_registrations
  where id = p_registration_id
  for update;

  if not found then
    raise exception 'Attendee registration was not found.';
  end if;

  if reg_record.status is distinct from 'checked_in'::public.event_attendee_status
    or reg_record.checked_in_at is null then
    raise exception 'Certificates can only be issued after verified event check-in.';
  end if;

  if reg_record.payment_status is distinct from 'not_required'::public.event_payment_status
    and reg_record.payment_status is distinct from 'paid'::public.event_payment_status then
    raise exception 'Payment is not verified for this registration.';
  end if;

  if reg_record.ticket_active is distinct from true then
    raise exception 'Inactive registrations cannot receive a certificate.';
  end if;

  select *
  into cert_record
  from public.event_certificates
  where registration_id = reg_record.id;

  if found then
    return cert_record;
  end if;

  select
    coalesce(nullif(btrim(e.name), ''), 'INNOVANTA Event'),
    coalesce(nullif(btrim(e.date_label), ''), e.calendar_date::text, 'TBA')
  into ev_name, ev_date
  from public.events e
  where e.id = reg_record.event_id;

  select u.id
  into matched_user_id
  from auth.users u
  where u.email_confirmed_at is not null
    and u.email is not null
    and lower(btrim(u.email)) = lower(btrim(reg_record.attendee_email))
  order by u.created_at asc
  limit 1;

  generated_number :=
    'INV-CERT-' ||
    to_char(coalesce(reg_record.checked_in_at, now()), 'YYYY') ||
    '-' ||
    upper(encode(extensions.gen_random_bytes(5), 'hex'));
  generated_token := encode(extensions.gen_random_bytes(24), 'hex');

  select p.id
  into valid_issuer_id
  from public.profiles p
  where p.id = coalesce(p_issued_by, reg_record.checked_in_by)
  limit 1;

  insert into public.event_certificates (
    registration_id,
    event_id,
    attendee_user_id,
    participant_name,
    participant_email,
    event_title,
    event_date,
    certificate_number,
    verification_token,
    issued_at,
    issued_by,
    status
  ) values (
    reg_record.id,
    reg_record.event_id,
    matched_user_id,
    btrim(reg_record.attendee_name),
    lower(btrim(reg_record.attendee_email)),
    coalesce(ev_name, 'INNOVANTA Event'),
    coalesce(ev_date, 'TBA'),
    generated_number,
    generated_token,
    coalesce(reg_record.checked_in_at, now()),
    valid_issuer_id,
    'issued'
  )
  on conflict (registration_id) do nothing
  returning * into cert_record;

  if cert_record.id is null then
    select *
    into cert_record
    from public.event_certificates
    where registration_id = reg_record.id;
  end if;

  return cert_record;
end;
$$;

revoke all on function public.issue_certificate_for_checked_in_registration(uuid, uuid) from public, anon, authenticated;
grant execute on function public.issue_certificate_for_checked_in_registration(uuid, uuid) to service_role;

-- 3. Automatic trigger issuance on verified transition to checked_in
create or replace function public.trigger_issue_certificate_on_checkin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is not distinct from 'checked_in'::public.event_attendee_status
    and old.status is distinct from 'checked_in'::public.event_attendee_status
    and new.checked_in_at is not null
    and new.ticket_active is true
    and (
      new.payment_status is not distinct from 'not_required'::public.event_payment_status
      or new.payment_status is not distinct from 'paid'::public.event_payment_status
    ) then
    perform public.issue_certificate_for_checked_in_registration(new.id, new.checked_in_by);
  end if;
  return new;
end;
$$;

revoke all on function public.trigger_issue_certificate_on_checkin() from public, anon, authenticated;

drop trigger if exists event_registration_issue_certificate on public.event_registrations;
create trigger event_registration_issue_certificate
after update of status on public.event_registrations
for each row execute function public.trigger_issue_certificate_on_checkin();

-- 4. Authenticated owner/admin recovery/retry RPC for checked-in registrations
create or replace function public.ensure_my_checked_in_certificate(p_registration_id uuid)
returns table (
  id uuid,
  registration_id uuid,
  event_id uuid,
  certificate_number text,
  verification_token text,
  participant_name text,
  event_name text,
  event_date text,
  issued_at timestamptz,
  status text,
  revoked_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  reg_record public.event_registrations%rowtype;
  caller_uid uuid := (select auth.uid());
  caller_is_admin boolean := coalesce((select public.is_admin()), false);
  is_owner boolean := false;
  cert_record public.event_certificates%rowtype;
begin
  if caller_uid is null then
    raise exception 'Authentication is required to access participation certificates.';
  end if;

  if p_registration_id is null then
    raise exception 'Registration ID is required.';
  end if;

  select *
  into reg_record
  from public.event_registrations
  where public.event_registrations.id = p_registration_id
  for update;

  if not found then
    raise exception 'Registration record was not found.';
  end if;

  if not caller_is_admin then
    select exists (
      select 1
      from auth.users u
      where u.id = caller_uid
        and u.email_confirmed_at is not null
        and u.email is not null
        and lower(btrim(u.email)) = lower(btrim(reg_record.attendee_email))
    ) into is_owner;

    if not is_owner then
      raise exception 'You do not have permission to access this registration certificate.';
    end if;
  end if;

  cert_record := public.issue_certificate_for_checked_in_registration(reg_record.id, reg_record.checked_in_by);

  return query
  select
    cert_record.id,
    cert_record.registration_id,
    cert_record.event_id,
    cert_record.certificate_number,
    cert_record.verification_token,
    cert_record.participant_name,
    cert_record.event_title,
    cert_record.event_date,
    cert_record.issued_at,
    cert_record.status,
    cert_record.revoked_at;
end;
$$;

revoke all on function public.ensure_my_checked_in_certificate(uuid) from public, anon;
grant execute on function public.ensure_my_checked_in_certificate(uuid) to authenticated;

-- 5. Authenticated attendee certificate listing (strictly self-scoped)
create or replace function public.get_my_event_certificates()
returns table (
  id uuid,
  registration_id uuid,
  event_id uuid,
  certificate_number text,
  verification_token text,
  participant_name text,
  event_name text,
  event_date text,
  issued_at timestamptz,
  status text,
  revoked_at timestamptz
)
language sql
security definer
set search_path = ''
as $$
  select
    c.id,
    c.registration_id,
    c.event_id,
    c.certificate_number,
    c.verification_token,
    c.participant_name,
    coalesce(nullif(btrim(e.name), ''), c.event_title),
    coalesce(nullif(btrim(e.date_label), ''), c.event_date),
    c.issued_at,
    c.status,
    c.revoked_at
  from public.event_certificates c
  join public.event_registrations r on r.id = c.registration_id
  left join public.events e on e.id = c.event_id
  where r.status is not distinct from 'checked_in'::public.event_attendee_status
    and r.checked_in_at is not null
    and r.ticket_active is true
    and (
      r.payment_status is not distinct from 'not_required'::public.event_payment_status
      or r.payment_status is not distinct from 'paid'::public.event_payment_status
    )
    and (
      (c.attendee_user_id is not null and c.attendee_user_id = (select auth.uid()))
      or exists (
        select 1
        from auth.users u
        where u.id = (select auth.uid())
          and u.email_confirmed_at is not null
          and u.email is not null
          and lower(btrim(c.participant_email)) = lower(btrim(u.email))
      )
    )
  order by c.issued_at desc;
$$;

revoke all on function public.get_my_event_certificates() from public, anon;
grant execute on function public.get_my_event_certificates() to authenticated;

-- 6. Public verification RPC (zero PII, exposes only safe verification fields)
create or replace function public.verify_public_certificate(p_token text)
returns table (
  verification_status text,
  certificate_number text,
  participant_name text,
  event_name text,
  event_date text,
  issued_at timestamptz,
  participation_status text,
  revoked_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  clean_token text := btrim(coalesce(p_token, ''));
  parsed_uuid uuid;
begin
  if clean_token = '' then
    return;
  end if;

  if clean_token ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    parsed_uuid := clean_token::uuid;
  end if;

  return query
  select
    case
      when c.status = 'revoked' then 'REVOKED'
      when r.status is distinct from 'checked_in'::public.event_attendee_status
        or r.ticket_active is distinct from true
        or (
          r.payment_status is distinct from 'not_required'::public.event_payment_status
          and r.payment_status is distinct from 'paid'::public.event_payment_status
        ) then 'INVALID'
      else 'VALID'
    end as verification_status,
    c.certificate_number,
    c.participant_name,
    coalesce(nullif(btrim(e.name), ''), c.event_title) as event_name,
    coalesce(nullif(btrim(e.date_label), ''), c.event_date) as event_date,
    c.issued_at,
    case
      when c.status = 'revoked' then 'Certificate Revoked'
      when r.status is not distinct from 'checked_in'::public.event_attendee_status then 'Confirmed Participant'
      else 'Invalid'
    end as participation_status,
    c.revoked_at
  from public.event_certificates c
  join public.event_registrations r on r.id = c.registration_id
  left join public.events e on e.id = c.event_id
  where c.verification_token = clean_token
     or upper(c.certificate_number) = upper(clean_token)
     or (parsed_uuid is not null and r.ticket_code = parsed_uuid)
  limit 1;
end;
$$;

revoke all on function public.verify_public_certificate(text) from public;
grant execute on function public.verify_public_certificate(text) to anon, authenticated;

-- Update legacy verify_certificate(uuid) to honor revocation & persisted certificates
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
    coalesce(c.participant_name, r.attendee_name),
    coalesce(c.event_title, e.name),
    coalesce(c.event_date, e.date_label, e.calendar_date::text),
    coalesce(c.issued_at, r.checked_in_at)
  from public.event_registrations r
  join public.events e on e.id = r.event_id
  left join public.event_certificates c on c.registration_id = r.id
  where r.ticket_code = p_uid
    and r.status is not distinct from 'checked_in'::public.event_attendee_status
    and r.checked_in_at is not null
    and r.ticket_active is true
    and (
      r.payment_status is not distinct from 'not_required'::public.event_payment_status
      or r.payment_status is not distinct from 'paid'::public.event_payment_status
    )
    and (c.id is null or c.status = 'issued')
  limit 1;
$$;

revoke all on function public.verify_certificate(uuid) from public;
grant execute on function public.verify_certificate(uuid) to anon, authenticated;

-- 7. Admin Certificate Management RPCs
create or replace function public.admin_list_event_certificates()
returns table (
  id uuid,
  registration_id uuid,
  event_id uuid,
  certificate_number text,
  verification_token text,
  participant_name text,
  participant_email text,
  event_name text,
  event_date text,
  issued_at timestamptz,
  status text,
  revoked_at timestamptz,
  revoked_reason text,
  reissued_at timestamptz,
  ticket_code uuid,
  checked_in_at timestamptz
)
language sql
security definer
set search_path = ''
as $$
  select
    c.id,
    c.registration_id,
    c.event_id,
    c.certificate_number,
    c.verification_token,
    c.participant_name,
    c.participant_email,
    coalesce(nullif(btrim(e.name), ''), c.event_title),
    coalesce(nullif(btrim(e.date_label), ''), c.event_date),
    c.issued_at,
    c.status,
    c.revoked_at,
    c.revoked_reason,
    c.reissued_at,
    r.ticket_code,
    r.checked_in_at
  from public.event_certificates c
  join public.event_registrations r on r.id = c.registration_id
  left join public.events e on e.id = c.event_id
  where coalesce((select public.is_admin()), false)
  order by c.issued_at desc;
$$;

revoke all on function public.admin_list_event_certificates() from public, anon;
grant execute on function public.admin_list_event_certificates() to authenticated;

create or replace function public.revoke_event_certificate(
  p_certificate_id uuid,
  p_reason text
)
returns public.event_certificates
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_reason text := btrim(coalesce(p_reason, ''));
  cert_record public.event_certificates%rowtype;
begin
  if not coalesce((select public.is_admin()), false) then
    raise exception 'Admin access is required to revoke certificates.';
  end if;

  if p_certificate_id is null then
    raise exception 'Certificate ID is required.';
  end if;

  if char_length(clean_reason) < 3 then
    raise exception 'Please provide a clear reason before revoking a certificate.';
  end if;

  select *
  into cert_record
  from public.event_certificates
  where id = p_certificate_id
  for update;

  if not found then
    raise exception 'Certificate record was not found.';
  end if;

  if cert_record.status = 'revoked' then
    raise exception 'This certificate is already revoked.';
  end if;

  update public.event_certificates
  set
    status = 'revoked',
    revoked_at = now(),
    revoked_by = (select auth.uid()),
    revoked_reason = clean_reason
  where id = cert_record.id
  returning * into cert_record;

  return cert_record;
end;
$$;

revoke all on function public.revoke_event_certificate(uuid, text) from public, anon;
grant execute on function public.revoke_event_certificate(uuid, text) to authenticated;

create or replace function public.reissue_event_certificate(
  p_certificate_id uuid,
  p_reason text default null
)
returns public.event_certificates
language plpgsql
security definer
set search_path = ''
as $$
declare
  cert_record public.event_certificates%rowtype;
  reg_record public.event_registrations%rowtype;
  new_token text;
begin
  if not coalesce((select public.is_admin()), false) then
    raise exception 'Admin access is required to reissue certificates.';
  end if;

  if p_certificate_id is null then
    raise exception 'Certificate ID is required.';
  end if;

  select *
  into cert_record
  from public.event_certificates
  where id = p_certificate_id
  for update;

  if not found then
    raise exception 'Certificate record was not found.';
  end if;

  select *
  into reg_record
  from public.event_registrations
  where id = cert_record.registration_id
  for share;

  if not found
    or reg_record.status is distinct from 'checked_in'::public.event_attendee_status
    or reg_record.ticket_active is distinct from true
    or (
      reg_record.payment_status is distinct from 'not_required'::public.event_payment_status
      and reg_record.payment_status is distinct from 'paid'::public.event_payment_status
    ) then
    raise exception 'Only verified, checked-in registrations can be reissued a certificate.';
  end if;

  new_token := encode(extensions.gen_random_bytes(24), 'hex');

  update public.event_certificates
  set
    status = 'issued',
    verification_token = new_token,
    revoked_at = null,
    revoked_by = null,
    revoked_reason = null,
    reissued_at = now(),
    reissued_by = (select auth.uid())
  where id = cert_record.id
  returning * into cert_record;

  return cert_record;
end;
$$;

revoke all on function public.reissue_event_certificate(uuid, text) from public, anon;
grant execute on function public.reissue_event_certificate(uuid, text) to authenticated;

-- 8. Backfill any pre-existing checked-in eligible registrations idempotently
do $$
declare
  reg_row record;
begin
  for reg_row in
    select r.id, r.checked_in_by
    from public.event_registrations r
    where r.status is not distinct from 'checked_in'::public.event_attendee_status
      and r.checked_in_at is not null
      and r.ticket_active is true
      and (
        r.payment_status is not distinct from 'not_required'::public.event_payment_status
        or r.payment_status is not distinct from 'paid'::public.event_payment_status
      )
      and not exists (
        select 1 from public.event_certificates c where c.registration_id = r.id
      )
  loop
    perform public.issue_certificate_for_checked_in_registration(reg_row.id, reg_row.checked_in_by);
  end loop;
end;
$$;

notify pgrst, 'reload schema';
