-- Corrective security migration for INNOVANTA Direct UPI QR Payments.
-- Fixes client-supplied amount trust, anonymous ticket modification/PII exposure,
-- split UTR columns (payment_id vs upi_transaction_ref), missing state-transition guards,
-- and missing admin payment review audit fields.

-- 1. Backfill missing upi_transaction_ref / payment_submitted_at safely where non-conflicting
do $$
begin
  update public.event_registrations r
  set
    upi_transaction_ref = upper(btrim(r.payment_id)),
    payment_submitted_at = coalesce(r.payment_submitted_at, r.registered_at)
  where r.upi_transaction_ref is null
    and r.payment_id is not null
    and btrim(r.payment_id) <> ''
    and not exists (
      select 1
      from public.event_registrations other
      where other.id <> r.id
        and lower(btrim(other.upi_transaction_ref)) = lower(btrim(r.payment_id))
    );
end;
$$;

-- 2. Enforce case-insensitive DB-level uniqueness on BOTH UTR storage columns
create unique index if not exists event_registrations_upi_ref_unique
  on public.event_registrations (lower(btrim(upi_transaction_ref)))
  where upi_transaction_ref is not null;

create unique index if not exists event_registrations_payment_id_unique_ci
  on public.event_registrations (lower(btrim(payment_id)))
  where payment_id is not null;

-- 3. Minimal non-PII submission receipt returned to guest/member callers
do $$
begin
  if not exists (
    select 1
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
      and t.typname = 'upi_payment_receipt'
  ) then
    create type public.upi_payment_receipt as (
      id uuid,
      event_id uuid,
      ticket_code uuid,
      payment_status public.event_payment_status,
      payment_provider text,
      upi_transaction_ref text,
      amount_paise integer,
      currency text,
      payment_submitted_at timestamptz
    );
  end if;
end;
$$;

-- Remove old insecure overload that accepted unauthenticated ticket_code + untrusted p_amount_paise
drop function if exists public.submit_event_upi_utr(uuid, text, integer);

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

  authoritative_amount_paise := coalesce(
    nullif(registration_record.amount_paise, 0),
    event_fee_paise,
    0
  );

  if authoritative_amount_paise <= 0 then
    raise exception 'No valid payable fee is configured for this registration.';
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
    raise exception 'This UPI transaction reference has already been submitted for another registration.';
  end if;

  update public.event_registrations
  set
    payment_status = 'payment_pending',
    payment_provider = 'upi_qr',
    payment_id = clean_utr,
    upi_transaction_ref = clean_utr,
    amount_paise = authoritative_amount_paise,
    currency = coalesce(nullif(currency, ''), 'INR'),
    payment_submitted_at = now()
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

-- 4. Keep legacy submit_event_upi_reference synchronized with cross-column UTR validation
create or replace function public.submit_event_upi_reference(
  p_registration_id uuid,
  p_email text,
  p_transaction_ref text
)
returns public.event_registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_email text := lower(btrim(coalesce(p_email, '')));
  clean_utr text := upper(btrim(coalesce(p_transaction_ref, '')));
  registration_record public.event_registrations%rowtype;
  event_fee_paise integer;
  authoritative_amount_paise integer;
begin
  if p_registration_id is null or clean_email = '' then
    raise exception 'Registration ID and email are required.';
  end if;

  if clean_utr !~ '^[A-Z0-9]{8,35}$' or clean_utr ~ '^(.)\1+$' then
    raise exception 'UTR / Transaction Reference ID must be 8–35 valid alphanumeric characters.';
  end if;

  select *
  into registration_record
  from public.event_registrations
  where id = p_registration_id
  for update;

  if not found or lower(btrim(registration_record.attendee_email)) <> clean_email then
    raise exception 'Registration not found or ownership could not be verified.';
  end if;

  if registration_record.status = 'cancelled'
    or registration_record.payment_status <> 'payment_pending'
    or coalesce(nullif(btrim(registration_record.upi_transaction_ref), ''), nullif(btrim(registration_record.payment_id), '')) is not null then
    raise exception 'Registration is not awaiting a UPI transaction reference.';
  end if;

  select entry_fee_paise into event_fee_paise from public.events where id = registration_record.event_id;
  authoritative_amount_paise := coalesce(nullif(registration_record.amount_paise, 0), event_fee_paise, 0);
  if authoritative_amount_paise <= 0 then
    raise exception 'No valid payable fee is configured for this registration.';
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
    raise exception 'This UPI transaction reference has already been submitted for another registration.';
  end if;

  update public.event_registrations
  set
    upi_transaction_ref = clean_utr,
    payment_id = clean_utr,
    payment_provider = 'upi_qr',
    amount_paise = authoritative_amount_paise,
    payment_submitted_at = now()
  where id = registration_record.id
  returning * into registration_record;

  return registration_record;
exception
  when unique_violation then
    raise exception 'This UPI transaction reference has already been submitted for another registration.';
end;
$$;

revoke all on function public.submit_event_upi_reference(uuid, text, text) from public;
grant execute on function public.submit_event_upi_reference(uuid, text, text) to anon, authenticated;

-- 5. Strictly enforce admin-only, pending-only payment review state transitions with audit trail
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
    authoritative_amount_paise := coalesce(nullif(registration_record.amount_paise, 0), event_fee_paise, 0);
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
      payment_reviewed_by = (select auth.uid())
    where id = registration_record.id
    returning * into registration_record;
  else
    update public.event_registrations
    set
      payment_status = 'failed',
      paid_at = null,
      payment_reviewed_at = now(),
      payment_reviewed_by = (select auth.uid())
    where id = registration_record.id
    returning * into registration_record;
  end if;

  return registration_record;
end;
$$;

revoke all on function public.verify_event_upi_payment(uuid, text) from public, anon;
grant execute on function public.verify_event_upi_payment(uuid, text) to authenticated;

create or replace function public.review_event_upi_payment(
  p_registration_id uuid,
  p_approve boolean
)
returns public.event_registrations
language plpgsql
security definer
set search_path = ''
as $$
begin
  return public.verify_event_upi_payment(
    p_registration_id,
    case when p_approve then 'approve' else 'reject' end
  );
end;
$$;

revoke all on function public.review_event_upi_payment(uuid, boolean) from public, anon;
grant execute on function public.review_event_upi_payment(uuid, boolean) to authenticated;
