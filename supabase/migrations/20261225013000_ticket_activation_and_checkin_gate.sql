-- Payment-gated ticket activation, duplicate check-in rejection, state-guard trigger,
-- and secure attendee status / pass lookup RPCs.
-- Builds on 20261225003000_fix_upi_qr_payment_security.sql.

-- 1. Add server-managed ticket activation columns to public.event_registrations
alter table public.event_registrations
  add column if not exists ticket_active boolean not null default false,
  add column if not exists ticket_issued_at timestamptz;

-- Backfill existing records cleanly: only non-cancelled paid or free registrations carry an active ticket
update public.event_registrations
set
  ticket_active = (status <> 'cancelled' and payment_status in ('not_required', 'paid')),
  ticket_issued_at = case
    when status <> 'cancelled' and payment_status in ('not_required', 'paid')
      then coalesce(ticket_issued_at, paid_at, registered_at)
    else null
  end
where ticket_active is distinct from (status <> 'cancelled' and payment_status in ('not_required', 'paid'))
   or (
     status <> 'cancelled'
     and payment_status in ('not_required', 'paid')
     and ticket_issued_at is null
   );

-- 2. Harden registration creation defaults: paid events start inactive (payment_pending)
create or replace function public.prepare_event_registration_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  fee integer;
begin
  select entry_fee_paise
  into fee
  from public.events
  where id = new.event_id;

  new.upi_transaction_ref := null;
  new.payment_id := null;
  new.payment_order_id := null;
  new.paid_at := null;
  new.payment_submitted_at := null;
  new.payment_reviewed_at := null;
  new.payment_reviewed_by := null;
  new.currency := 'INR';

  if coalesce(fee, 0) > 0 then
    new.payment_status := 'payment_pending';
    new.payment_provider := 'upi_qr';
    new.amount_paise := fee;
    new.ticket_active := false;
    new.ticket_issued_at := null;
  else
    new.payment_status := 'not_required';
    new.payment_provider := null;
    new.amount_paise := 0;
    new.ticket_active := (coalesce(new.status, 'confirmed'::public.event_attendee_status) <> 'cancelled');
    new.ticket_issued_at := case
      when coalesce(new.status, 'confirmed'::public.event_attendee_status) <> 'cancelled' then now()
      else null
    end;
  end if;

  return new;
end;
$$;

drop trigger if exists event_registration_payment_defaults on public.event_registrations;
create trigger event_registration_payment_defaults
before insert on public.event_registrations
for each row execute function public.prepare_event_registration_payment();

-- 3. Trigger guard preventing client-side payment approval or ticket activation
-- Declared SECURITY INVOKER so `current_user` reflects whether UPDATE comes from a direct client role
-- (`anon`/`authenticated`) or from a trusted SECURITY DEFINER backend RPC (`postgres`/`supabase_admin`).
create or replace function public.guard_event_registration_payment_and_ticket()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  in_trusted_rpc boolean := current_user not in ('anon', 'authenticated');
  caller_is_admin boolean := coalesce((select public.is_admin()), false);
begin
  if not in_trusted_rpc and not caller_is_admin then
    if new.payment_status is distinct from old.payment_status
      or new.ticket_active is distinct from old.ticket_active
      or new.ticket_issued_at is distinct from old.ticket_issued_at
      or new.amount_paise is distinct from old.amount_paise
      or new.paid_at is distinct from old.paid_at
      or new.payment_submitted_at is distinct from old.payment_submitted_at
      or new.payment_reviewed_at is distinct from old.payment_reviewed_at
      or new.payment_reviewed_by is distinct from old.payment_reviewed_by
      or new.upi_transaction_ref is distinct from old.upi_transaction_ref
      or new.payment_id is distinct from old.payment_id then
      raise exception 'Only authorized administrators can update payment verification or ticket activation state.';
    end if;
  end if;

  -- Enforce strict server invariants regardless of update path
  if new.status = 'cancelled' or new.payment_status in ('payment_pending', 'failed', 'refunded') then
    new.ticket_active := false;
    new.ticket_issued_at := null;
    if new.payment_status <> 'refunded' then
      new.paid_at := null;
    end if;
  elsif new.payment_status = 'paid' then
    if coalesce(nullif(btrim(new.upi_transaction_ref), ''), nullif(btrim(new.payment_id), ''), '') = ''
      or coalesce(new.amount_paise, 0) <= 0 then
      raise exception 'Cannot mark registration paid without a valid UTR reference and payable amount.';
    end if;
    new.paid_at := coalesce(new.paid_at, now());
    new.ticket_active := true;
    new.ticket_issued_at := coalesce(new.ticket_issued_at, new.paid_at, now());
  elsif new.payment_status = 'not_required' then
    new.ticket_active := true;
    new.ticket_issued_at := coalesce(new.ticket_issued_at, now());
  end if;

  return new;
end;
$$;

drop trigger if exists event_registration_state_guard on public.event_registrations;
create trigger event_registration_state_guard
before update on public.event_registrations
for each row execute function public.guard_event_registration_payment_and_ticket();

-- 4. Synchronize submit_event_upi_utr & verify_event_upi_payment with ticket_active lifecycle
create or replace function public.submit_event_upi_utr(
  p_ticket_code uuid,
  p_email text,
  p_utr text,
  p_expected_amount_paise integer default null
)
returns public.upi_payment_receipt
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_email text := lower(btrim(coalesce(p_email, '')));
  clean_utr text := upper(btrim(coalesce(p_utr, '')));
  registration_record public.event_registrations%rowtype;
  event_fee_paise integer;
  authoritative_amount_paise integer;
  receipt public.upi_payment_receipt;
begin
  if p_ticket_code is null then
    raise exception 'Ticket code is required.';
  end if;

  if clean_email = '' or position('@' in clean_email) <= 1 then
    raise exception 'Registration email is required to submit payment details.';
  end if;

  if clean_utr !~ '^[A-Z0-9]{8,35}$' or clean_utr ~ '^(.)\1+$' then
    raise exception 'UTR / Transaction Reference ID must be 8–35 valid alphanumeric characters.';
  end if;

  perform pg_advisory_xact_lock(hashtext('upi_utr:' || lower(clean_utr)));

  select *
  into registration_record
  from public.event_registrations
  where ticket_code = p_ticket_code
  for update;

  if not found then
    raise exception 'Registration record was not found.';
  end if;

  if lower(btrim(registration_record.attendee_email)) <> clean_email then
    raise exception 'Registration ownership could not be verified for this ticket.';
  end if;

  if registration_record.status = 'cancelled' then
    raise exception 'Cancelled registrations cannot accept payments.';
  end if;

  if registration_record.payment_status = 'not_required' then
    raise exception 'This event does not require a payment.';
  end if;

  if registration_record.payment_status = 'paid' then
    raise exception 'Payment has already been verified for this registration.';
  end if;

  if registration_record.payment_status = 'refunded' then
    raise exception 'This registration payment has been refunded.';
  end if;

  if registration_record.payment_status = 'failed' then
    raise exception 'Previous payment verification was rejected. Please contact the event organizers.';
  end if;

  if registration_record.payment_status <> 'payment_pending' then
    raise exception 'This registration is not awaiting payment.';
  end if;

  if coalesce(nullif(btrim(registration_record.upi_transaction_ref), ''), nullif(btrim(registration_record.payment_id), '')) is not null then
    raise exception 'A UPI transaction reference has already been submitted and is awaiting verification.';
  end if;

  select entry_fee_paise
  into event_fee_paise
  from public.events
  where id = registration_record.event_id;

  authoritative_amount_paise := coalesce(nullif(event_fee_paise, 0), 0);

  if authoritative_amount_paise <= 0 then
    raise exception 'No valid payable fee is configured for this event.';
  end if;

  if p_expected_amount_paise is not null and p_expected_amount_paise <> authoritative_amount_paise then
    raise exception 'Payment amount does not match the official event fee.';
  end if;

  if exists (
    select 1
    from public.event_registrations existing_reg
    where existing_reg.id <> registration_record.id
      and (
        lower(btrim(existing_reg.upi_transaction_ref)) = lower(clean_utr)
        or lower(btrim(existing_reg.payment_id)) = lower(clean_utr)
      )
  ) then
    raise exception 'This UPI transaction reference has already been submitted for another registration.'
      using errcode = '23505';
  end if;

  -- Ticket MUST remain inactive and payment_status MUST remain payment_pending until admin approval
  update public.event_registrations
  set
    payment_status = 'payment_pending',
    payment_provider = 'upi_qr',
    payment_id = clean_utr,
    upi_transaction_ref = clean_utr,
    amount_paise = authoritative_amount_paise,
    currency = coalesce(nullif(currency, ''), 'INR'),
    payment_submitted_at = now(),
    ticket_active = false,
    ticket_issued_at = null
  where id = registration_record.id
  returning
    id,
    event_id,
    ticket_code,
    payment_status,
    payment_provider,
    upi_transaction_ref,
    amount_paise,
    currency,
    payment_submitted_at
  into receipt;

  return receipt;
exception
  when unique_violation then
    raise exception 'This UPI transaction reference has already been submitted for another registration.';
end;
$$;

revoke all on function public.submit_event_upi_utr(uuid, text, text, integer) from public;
grant execute on function public.submit_event_upi_utr(uuid, text, text, integer) to anon, authenticated;

create or replace function public.verify_event_upi_payment(
  p_registration_id uuid,
  p_action text
)
returns public.event_registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  registration_record public.event_registrations%rowtype;
  submitted_ref text;
  event_fee_paise integer;
  authoritative_amount_paise integer;
begin
  if not (select public.is_admin()) then
    raise exception 'Admin access is required to verify payments.';
  end if;

  if p_action not in ('approve', 'reject') then
    raise exception 'Invalid payment verification action.';
  end if;

  select *
  into registration_record
  from public.event_registrations
  where id = p_registration_id
  for update;

  if not found then
    raise exception 'Registration record was not found.';
  end if;

  if registration_record.status = 'cancelled' then
    raise exception 'A cancelled registration cannot be verified.';
  end if;

  if registration_record.payment_status <> 'payment_pending' then
    raise exception 'Only pending payments can be approved or rejected.';
  end if;

  submitted_ref := upper(btrim(coalesce(
    nullif(btrim(registration_record.upi_transaction_ref), ''),
    nullif(btrim(registration_record.payment_id), ''),
    ''
  )));

  if p_action = 'approve' then
    if submitted_ref = '' then
      raise exception 'Cannot approve payment until the attendee submits a UTR / transaction reference.';
    end if;

    select entry_fee_paise into event_fee_paise from public.events where id = registration_record.event_id;
    authoritative_amount_paise := coalesce(
      nullif(event_fee_paise, 0),
      nullif(registration_record.amount_paise, 0),
      0
    );
    if authoritative_amount_paise <= 0 then
      raise exception 'Cannot approve a payment with an invalid payable amount.';
    end if;

    update public.event_registrations
    set
      payment_status = 'paid',
      payment_provider = coalesce(nullif(payment_provider, ''), 'upi_qr'),
      upi_transaction_ref = coalesce(nullif(btrim(upi_transaction_ref), ''), submitted_ref),
      payment_id = coalesce(nullif(btrim(payment_id), ''), submitted_ref),
      amount_paise = authoritative_amount_paise,
      paid_at = now(),
      payment_reviewed_at = now(),
      payment_reviewed_by = (select auth.uid()),
      ticket_active = true,
      ticket_issued_at = now()
    where id = registration_record.id
    returning * into registration_record;
  else
    update public.event_registrations
    set
      payment_status = 'failed',
      paid_at = null,
      payment_reviewed_at = now(),
      payment_reviewed_by = (select auth.uid()),
      ticket_active = false,
      ticket_issued_at = null
    where id = registration_record.id
    returning * into registration_record;
  end if;

  return registration_record;
end;
$$;

revoke all on function public.verify_event_upi_payment(uuid, text) from public, anon;
grant execute on function public.verify_event_upi_payment(uuid, text) to authenticated;

-- 5. Atomic single-use, payment-and-activation-gated QR check-in
create or replace function public.check_in_event_attendee(p_ticket_code uuid)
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

  if p_ticket_code is null then
    raise exception 'A valid ticket code is required for check-in.';
  end if;

  select *
  into registration_record
  from public.event_registrations
  where ticket_code = p_ticket_code
  for update;

  if not found then
    raise exception 'No attendee registration was found for this ticket.';
  end if;

  if registration_record.status = 'cancelled' then
    raise exception 'A cancelled registration cannot be checked in.';
  end if;

  if registration_record.status = 'checked_in' or registration_record.checked_in_at is not null then
    raise exception 'This ticket has already been checked in and cannot be reused.';
  end if;

  if registration_record.payment_status = 'payment_pending' then
    raise exception 'Payment verification is still pending. Entry ticket is inactive.';
  end if;

  if registration_record.payment_status = 'failed' then
    raise exception 'Payment was rejected. This ticket is inactive.';
  end if;

  if registration_record.payment_status = 'refunded' then
    raise exception 'Payment has been refunded. Ticket access has been revoked.';
  end if;

  if registration_record.payment_status not in ('not_required', 'paid') then
    raise exception 'Payment is not verified. This attendee cannot be checked in.';
  end if;

  if registration_record.ticket_active is not true then
    raise exception 'This ticket is not active yet. Verify payment before check-in.';
  end if;

  update public.event_registrations
  set
    status = 'checked_in',
    checked_in_at = now(),
    checked_in_by = (select auth.uid())
  where id = registration_record.id
  returning * into registration_record;

  return registration_record;
end;
$$;

revoke all on function public.check_in_event_attendee(uuid) from public, anon;
grant execute on function public.check_in_event_attendee(uuid) to authenticated;

create or replace function public.set_event_attendee_check_in(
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

  select *
  into registration_record
  from public.event_registrations
  where id = p_registration_id
  for update;

  if not found then
    raise exception 'The attendee registration was not found.';
  end if;

  if registration_record.status = 'cancelled' then
    raise exception 'A cancelled registration cannot be checked in.';
  end if;

  if p_checked_in then
    if registration_record.status = 'checked_in' or registration_record.checked_in_at is not null then
      raise exception 'This ticket has already been checked in.';
    end if;

    if registration_record.payment_status not in ('not_required', 'paid') or registration_record.ticket_active is not true then
      raise exception 'Payment is not verified or ticket is inactive. This attendee cannot be checked in.';
    end if;
  end if;

  update public.event_registrations
  set
    status = case when p_checked_in then 'checked_in'::public.event_attendee_status else 'confirmed'::public.event_attendee_status end,
    checked_in_at = case when p_checked_in then now() else null end,
    checked_in_by = case when p_checked_in then (select auth.uid()) else null end
  where id = registration_record.id
  returning * into registration_record;

  return registration_record;
end;
$$;

revoke all on function public.set_event_attendee_check_in(uuid, boolean) from public, anon;
grant execute on function public.set_event_attendee_check_in(uuid, boolean) to authenticated;

-- 6. Secure, non-PII-leaking ticket & payment status lookup for attendees
do $$
begin
  if not exists (
    select 1
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
      and t.typname = 'attendee_ticket_status'
  ) then
    create type public.attendee_ticket_status as (
      registration_id uuid,
      event_id uuid,
      event_name text,
      event_date text,
      event_venue text,
      attendee_name text,
      attendee_email text,
      ticket_code uuid,
      status public.event_attendee_status,
      payment_status public.event_payment_status,
      ticket_active boolean,
      ticket_issued_at timestamptz,
      amount_paise integer,
      upi_transaction_ref text,
      payment_submitted_at timestamptz,
      payment_reviewed_at timestamptz,
      registered_at timestamptz,
      checked_in_at timestamptz
    );
  end if;
end;
$$;

create or replace function public.lookup_event_ticket_status(
  p_ticket_code uuid,
  p_email text
)
returns public.attendee_ticket_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_email text := lower(btrim(coalesce(p_email, '')));
  result_row public.attendee_ticket_status;
begin
  if p_ticket_code is null or clean_email = '' or position('@' in clean_email) <= 1 then
    raise exception 'Enter both your ticket ID and registered email address.';
  end if;

  select
    r.id,
    r.event_id,
    coalesce(e.name, 'INNOVANTA Event'),
    coalesce(e.date_label, ''),
    coalesce(e.venue, ''),
    case
      when r.ticket_active is true and r.status <> 'cancelled' then r.attendee_name
      else left(btrim(r.attendee_name), 1) || '***'
    end,
    regexp_replace(r.attendee_email, '(^.).*(@.*$)', '\1***\2'),
    r.ticket_code,
    r.status,
    r.payment_status,
    r.ticket_active,
    r.ticket_issued_at,
    r.amount_paise,
    coalesce(nullif(btrim(r.upi_transaction_ref), ''), nullif(btrim(r.payment_id), '')),
    r.payment_submitted_at,
    r.payment_reviewed_at,
    r.registered_at,
    r.checked_in_at
  into result_row
  from public.event_registrations r
  left join public.events e on e.id = r.event_id
  where r.ticket_code = p_ticket_code
    and lower(btrim(r.attendee_email)) = clean_email
  limit 1;

  if result_row.registration_id is null then
    raise exception 'No matching registration was found for that ticket ID and email.';
  end if;

  return result_row;
end;
$$;

revoke all on function public.lookup_event_ticket_status(uuid, text) from public;
grant execute on function public.lookup_event_ticket_status(uuid, text) to anon, authenticated;

create or replace function public.get_my_event_passes()
returns setof public.attendee_ticket_status
language sql
security definer
set search_path = ''
as $$
  select
    r.id,
    r.event_id,
    coalesce(e.name, 'INNOVANTA Event'),
    coalesce(e.date_label, ''),
    coalesce(e.venue, ''),
    case
      when r.ticket_active is true and r.status <> 'cancelled' then r.attendee_name
      else left(btrim(r.attendee_name), 1) || '***'
    end,
    regexp_replace(r.attendee_email, '(^.).*(@.*$)', '\1***\2'),
    r.ticket_code,
    r.status,
    r.payment_status,
    r.ticket_active,
    r.ticket_issued_at,
    r.amount_paise,
    coalesce(nullif(btrim(r.upi_transaction_ref), ''), nullif(btrim(r.payment_id), '')),
    r.payment_submitted_at,
    r.payment_reviewed_at,
    r.registered_at,
    r.checked_in_at
  from public.event_registrations r
  left join public.events e on e.id = r.event_id
  where exists (
    select 1
    from auth.users as auth_user
    where auth_user.id = (select auth.uid())
      and auth_user.email_confirmed_at is not null
      and auth_user.email is not null
      and lower(btrim(r.attendee_email)) = lower(btrim(auth_user.email))
  )
  order by r.registered_at desc;
$$;

revoke all on function public.get_my_event_passes() from public, anon;
grant execute on function public.get_my_event_passes() to authenticated;

notify pgrst, 'reload schema';
