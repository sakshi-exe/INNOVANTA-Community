-- Final corrective security hardening for INNOVANTA UPI payments, ticket activation,
-- irreversible single-use check-in, NULL-safe trigger/RPC guards, and deadlock-free UTR locks.
-- Additive migration built on 20261225003000 and 20261225013000.

-- 1. NULL-safe, irreversible, single-use admin check-in via set_event_attendee_check_in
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
  if not coalesce((select public.is_admin()), false) then
    raise exception 'Admin access is required to update attendee check-in.';
  end if;

  if p_registration_id is null then
    raise exception 'A valid registration ID is required.';
  end if;

  if p_checked_in is distinct from true then
    raise exception 'Check-in is single-use and cannot be reversed once recorded.';
  end if;

  select *
  into registration_record
  from public.event_registrations
  where id = p_registration_id
  for update;

  if not found then
    raise exception 'The attendee registration was not found.';
  end if;

  if registration_record.status is not distinct from 'cancelled'::public.event_attendee_status then
    raise exception 'A cancelled registration cannot be checked in.';
  end if;

  if registration_record.status is not distinct from 'checked_in'::public.event_attendee_status
    or registration_record.checked_in_at is not null
    or registration_record.checked_in_by is not null then
    raise exception 'This ticket has already been checked in and cannot be reused.';
  end if;

  if registration_record.payment_status is null then
    raise exception 'Payment status is missing. This attendee cannot be checked in.';
  end if;

  if registration_record.payment_status is not distinct from 'payment_pending'::public.event_payment_status then
    raise exception 'Payment verification is still pending. Entry ticket is inactive.';
  end if;

  if registration_record.payment_status is not distinct from 'failed'::public.event_payment_status then
    raise exception 'Payment was rejected. This ticket is inactive.';
  end if;

  if registration_record.payment_status is not distinct from 'refunded'::public.event_payment_status then
    raise exception 'Payment has been refunded. Ticket access has been revoked.';
  end if;

  if registration_record.payment_status is distinct from 'not_required'::public.event_payment_status
    and registration_record.payment_status is distinct from 'paid'::public.event_payment_status then
    raise exception 'Payment is not verified. This attendee cannot be checked in.';
  end if;

  if registration_record.ticket_active is distinct from true then
    raise exception 'This ticket is not active yet. Verify payment before check-in.';
  end if;

  update public.event_registrations
  set
    status = 'checked_in'::public.event_attendee_status,
    checked_in_at = now(),
    checked_in_by = (select auth.uid())
  where id = registration_record.id
  returning * into registration_record;

  return registration_record;
end;
$$;

revoke all on function public.set_event_attendee_check_in(uuid, boolean) from public, anon;
grant execute on function public.set_event_attendee_check_in(uuid, boolean) to authenticated;

-- 2. NULL-safe, single-use atomic QR check-in with fail-closed admin check
create or replace function public.check_in_event_attendee(p_ticket_code uuid)
returns public.event_registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  registration_record public.event_registrations%rowtype;
begin
  if not coalesce((select public.is_admin()), false) then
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

  if registration_record.status is not distinct from 'cancelled'::public.event_attendee_status then
    raise exception 'A cancelled registration cannot be checked in.';
  end if;

  if registration_record.status is not distinct from 'checked_in'::public.event_attendee_status
    or registration_record.checked_in_at is not null
    or registration_record.checked_in_by is not null then
    raise exception 'This ticket has already been checked in and cannot be reused.';
  end if;

  if registration_record.payment_status is null then
    raise exception 'Payment status is missing. This attendee cannot be checked in.';
  end if;

  if registration_record.payment_status is not distinct from 'payment_pending'::public.event_payment_status then
    raise exception 'Payment verification is still pending. Entry ticket is inactive.';
  end if;

  if registration_record.payment_status is not distinct from 'failed'::public.event_payment_status then
    raise exception 'Payment was rejected. This ticket is inactive.';
  end if;

  if registration_record.payment_status is not distinct from 'refunded'::public.event_payment_status then
    raise exception 'Payment has been refunded. Ticket access has been revoked.';
  end if;

  if registration_record.payment_status is distinct from 'not_required'::public.event_payment_status
    and registration_record.payment_status is distinct from 'paid'::public.event_payment_status then
    raise exception 'Payment is not verified. This attendee cannot be checked in.';
  end if;

  if registration_record.ticket_active is distinct from true then
    raise exception 'This ticket is not active yet. Verify payment before check-in.';
  end if;

  update public.event_registrations
  set
    status = 'checked_in'::public.event_attendee_status,
    checked_in_at = now(),
    checked_in_by = (select auth.uid())
  where id = registration_record.id
  returning * into registration_record;

  return registration_record;
end;
$$;

revoke all on function public.check_in_event_attendee(uuid) from public, anon;
grant execute on function public.check_in_event_attendee(uuid) to authenticated;

-- 3. NULL-safe state transition and check-in immutability trigger guard
create or replace function public.guard_event_registration_payment_and_ticket()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  in_trusted_rpc boolean := current_user not in ('anon', 'authenticated');
  caller_is_admin boolean := coalesce((select public.is_admin()), false);
  event_fee_paise integer;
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
      or new.payment_id is distinct from old.payment_id
      or new.status is distinct from old.status
      or new.checked_in_at is distinct from old.checked_in_at
      or new.checked_in_by is distinct from old.checked_in_by then
      raise exception 'Only authorized administrators can update payment verification, ticket activation, or check-in state.';
    end if;
  end if;

  -- Check-in is irreversible: once checked in, status and audit metadata cannot be reversed or tampered with
  if (old.status is not distinct from 'checked_in'::public.event_attendee_status
    or old.checked_in_at is not null
    or old.checked_in_by is not null) and (
    new.status is distinct from 'checked_in'::public.event_attendee_status
    or new.checked_in_at is distinct from old.checked_in_at
    or new.checked_in_by is distinct from old.checked_in_by
  ) then
    raise exception 'Checked-in tickets are single-use and cannot be reversed or modified.';
  end if;

  if (old.status is not distinct from 'cancelled'::public.event_attendee_status
    or new.status is not distinct from 'cancelled'::public.event_attendee_status)
    and new.payment_status is not distinct from 'paid'::public.event_payment_status
    and old.payment_status is distinct from 'paid'::public.event_payment_status then
    raise exception 'A cancelled registration cannot be approved as paid.';
  end if;

  if old.payment_status is distinct from 'not_required'::public.event_payment_status
    and new.payment_status is not distinct from 'not_required'::public.event_payment_status then
    select entry_fee_paise
    into event_fee_paise
    from public.events
    where id = new.event_id;

    if coalesce(event_fee_paise, 0) > 0 then
      raise exception 'Paid event registrations cannot be converted to not_required.';
    end if;
  end if;

  -- Enforce strict payment & ticket activation invariants regardless of update path
  if new.status is not distinct from 'cancelled'::public.event_attendee_status
    or new.payment_status is null
    or new.payment_status in ('payment_pending', 'failed', 'refunded') then
    new.ticket_active := false;
    new.ticket_issued_at := null;
    if new.payment_status is distinct from 'refunded'::public.event_payment_status then
      new.paid_at := null;
    end if;
  elsif new.payment_status is not distinct from 'paid'::public.event_payment_status then
    if coalesce(nullif(btrim(new.upi_transaction_ref), ''), nullif(btrim(new.payment_id), ''), '') = ''
      or coalesce(new.amount_paise, 0) <= 0 then
      raise exception 'Cannot mark registration paid without a valid UTR reference and payable amount.';
    end if;
    new.paid_at := coalesce(new.paid_at, now());
    new.ticket_active := true;
    new.ticket_issued_at := coalesce(new.ticket_issued_at, new.paid_at, now());
  elsif new.payment_status is not distinct from 'not_required'::public.event_payment_status then
    new.ticket_active := true;
    new.ticket_issued_at := coalesce(new.ticket_issued_at, now());
  end if;

  -- NULL-safe payment and activation gate for any check-in transition
  if new.status is not distinct from 'checked_in'::public.event_attendee_status
    or new.checked_in_at is not null
    or new.checked_in_by is not null then
    if new.status is distinct from 'checked_in'::public.event_attendee_status then
      raise exception 'Check-in metadata cannot be set without checked_in status.';
    end if;
    if old.status is not distinct from 'cancelled'::public.event_attendee_status then
      raise exception 'A cancelled registration cannot be checked in.';
    end if;
    if new.payment_status is distinct from 'not_required'::public.event_payment_status
      and new.payment_status is distinct from 'paid'::public.event_payment_status then
      raise exception 'Cannot check in a registration without verified payment.';
    end if;
    if new.ticket_active is distinct from true then
      raise exception 'Cannot check in a registration without an active ticket.';
    end if;
    new.checked_in_at := coalesce(new.checked_in_at, now());
    new.checked_in_by := coalesce(new.checked_in_by, (select auth.uid()));
  end if;

  return new;
end;
$$;

-- 4. Reject pre-checked-in registration inserts across BOTH paid and free events
create or replace function public.prepare_event_registration_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  fee integer;
begin
  if new.status is not distinct from 'checked_in'::public.event_attendee_status
    or new.checked_in_at is not null
    or new.checked_in_by is not null then
    raise exception 'New registrations cannot be created in a checked-in state.';
  end if;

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
    new.ticket_active := (new.status is distinct from 'cancelled'::public.event_attendee_status);
    new.ticket_issued_at := case
      when new.status is distinct from 'cancelled'::public.event_attendee_status then now()
      else null
    end;
  end if;

  return new;
end;
$$;

-- 5. Harden NULL-safe checks in UTR submission & admin payment verification RPCs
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

  if lower(btrim(coalesce(registration_record.attendee_email, ''))) <> clean_email then
    raise exception 'Registration ownership could not be verified for this ticket.';
  end if;

  if registration_record.status is not distinct from 'cancelled'::public.event_attendee_status then
    raise exception 'Cancelled registrations cannot accept payments.';
  end if;

  if registration_record.payment_status is not distinct from 'not_required'::public.event_payment_status then
    raise exception 'This event does not require a payment.';
  end if;

  if registration_record.payment_status is not distinct from 'paid'::public.event_payment_status then
    raise exception 'Payment has already been verified for this registration.';
  end if;

  if registration_record.payment_status is not distinct from 'refunded'::public.event_payment_status then
    raise exception 'This registration payment has been refunded.';
  end if;

  if registration_record.payment_status is not distinct from 'failed'::public.event_payment_status then
    raise exception 'Previous payment verification was rejected. Please contact the event organizers.';
  end if;

  if registration_record.payment_status is distinct from 'payment_pending'::public.event_payment_status then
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
  if not coalesce((select public.is_admin()), false) then
    raise exception 'Admin access is required to verify payments.';
  end if;

  if p_registration_id is null then
    raise exception 'Registration ID is required.';
  end if;

  if p_action is distinct from 'approve' and p_action is distinct from 'reject' then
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

  if registration_record.status is not distinct from 'cancelled'::public.event_attendee_status then
    raise exception 'A cancelled registration cannot be verified.';
  end if;

  if registration_record.payment_status is distinct from 'payment_pending'::public.event_payment_status then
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

-- 6. Deterministic advisory lock ordering in cross-column UTR uniqueness guard
create or replace function public.enforce_unique_cross_column_upi_utr()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  norm_upi text := nullif(upper(btrim(coalesce(new.upi_transaction_ref, ''))), '');
  norm_pay_id text := nullif(btrim(coalesce(new.payment_id, '')), '');
  lock_key_a text;
  lock_key_b text;
begin
  new.upi_transaction_ref := norm_upi;
  new.payment_id := norm_pay_id;

  if norm_upi is not null then
    if norm_upi !~ '^[A-Z0-9]{8,35}$' or norm_upi ~ '^(.)\1+$' then
      raise exception 'UTR / Transaction Reference ID must be 8–35 valid alphanumeric characters.';
    end if;
  end if;

  if norm_upi is not null and norm_pay_id is not null and lower(norm_upi) <> lower(norm_pay_id) then
    lock_key_a := least('upi_utr:' || lower(norm_upi), 'upi_utr:' || lower(norm_pay_id));
    lock_key_b := greatest('upi_utr:' || lower(norm_upi), 'upi_utr:' || lower(norm_pay_id));
    perform pg_advisory_xact_lock(hashtext(lock_key_a));
    perform pg_advisory_xact_lock(hashtext(lock_key_b));
  elsif coalesce(norm_upi, norm_pay_id) is not null then
    perform pg_advisory_xact_lock(hashtext('upi_utr:' || lower(coalesce(norm_upi, norm_pay_id))));
  end if;

  if norm_upi is not null and exists (
    select 1
    from public.event_registrations other
    where other.id <> new.id
      and (
        lower(btrim(other.upi_transaction_ref)) = lower(norm_upi)
        or lower(btrim(other.payment_id)) = lower(norm_upi)
      )
  ) then
    raise exception 'This UPI transaction reference has already been submitted for another registration.'
      using errcode = '23505';
  end if;

  if norm_pay_id is not null and lower(norm_pay_id) <> coalesce(lower(norm_upi), '') and exists (
    select 1
    from public.event_registrations other
    where other.id <> new.id
      and (
        lower(btrim(other.payment_id)) = lower(norm_pay_id)
        or lower(btrim(other.upi_transaction_ref)) = lower(norm_pay_id)
      )
  ) then
    raise exception 'This UPI transaction reference has already been submitted for another registration.'
      using errcode = '23505';
  end if;

  return new;
end;
$$;

notify pgrst, 'reload schema';
