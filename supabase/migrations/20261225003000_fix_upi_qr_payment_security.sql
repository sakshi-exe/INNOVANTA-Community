-- Corrective security migration for INNOVANTA Direct UPI QR Payments.
-- Hardens registration amount initialization, cross-column UTR uniqueness (payment_id vs upi_transaction_ref),
-- non-PII ownership-verified UTR submission, strict state transitions, and admin payment review audit fields.
-- Already-applied migrations (20261201..20261216) remain untouched; this migration is safe to inspect & apply once.

-- 0. Ensure prerequisite UPI columns exist idempotently before normalization/backfill
do $$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'events'
      and column_name = 'entry_fee_paise'
  ) then
    alter table public.events
      add column entry_fee_paise integer not null default 0
      constraint events_entry_fee_paise_check check (entry_fee_paise >= 0);
  end if;
end;
$$;

alter table public.event_registrations
  add column if not exists upi_transaction_ref text,
  add column if not exists payment_submitted_at timestamptz,
  add column if not exists payment_reviewed_at timestamptz,
  add column if not exists payment_reviewed_by uuid references public.profiles(id) on delete set null;

-- 1. Non-destructive normalization, safe backfill, fee sync, and duplicate pre-flight check
do $$
declare
  dup_report text;
begin
  -- Normalize blank/whitespace references to NULL before indexing
  update public.event_registrations
  set
    upi_transaction_ref = nullif(upper(btrim(upi_transaction_ref)), ''),
    payment_id = nullif(btrim(payment_id), '')
  where
    (upi_transaction_ref is not null and upi_transaction_ref <> nullif(upper(btrim(upi_transaction_ref)), ''))
    or (payment_id is not null and payment_id <> nullif(btrim(payment_id), ''));

  -- Backfill upi_transaction_ref from legacy payment_id where non-conflicting
  update public.event_registrations r
  set
    upi_transaction_ref = upper(btrim(r.payment_id)),
    payment_submitted_at = coalesce(r.payment_submitted_at, r.registered_at)
  where r.upi_transaction_ref is null
    and r.payment_id is not null
    and btrim(r.payment_id) <> ''
    and upper(btrim(r.payment_id)) ~ '^[A-Z0-9]{8,35}$'
    and not exists (
      select 1
      from public.event_registrations other
      where other.id <> r.id
        and (
          lower(btrim(other.upi_transaction_ref)) = lower(btrim(r.payment_id))
          or lower(btrim(other.payment_id)) = lower(btrim(r.payment_id))
        )
    );

  -- Backfill payment_id from upi_transaction_ref where non-conflicting
  update public.event_registrations r
  set payment_id = upper(btrim(r.upi_transaction_ref))
  where r.payment_id is null
    and r.upi_transaction_ref is not null
    and btrim(r.upi_transaction_ref) <> ''
    and not exists (
      select 1
      from public.event_registrations other
      where other.id <> r.id
        and (
          lower(btrim(other.payment_id)) = lower(btrim(r.upi_transaction_ref))
          or lower(btrim(other.upi_transaction_ref)) = lower(btrim(r.upi_transaction_ref))
        )
    );

  -- Reconcile untouched pending registrations with official event pricing
  update public.event_registrations r
  set amount_paise = e.entry_fee_paise
  from public.events e
  where r.event_id = e.id
    and r.payment_status = 'payment_pending'
    and r.upi_transaction_ref is null
    and r.payment_id is null
    and coalesce(e.entry_fee_paise, 0) > 0
    and coalesce(r.amount_paise, 0) <> e.entry_fee_paise;

  -- Pre-flight check for case-insensitive duplicates within or across payment_id / upi_transaction_ref
  select string_agg(issue, '; ')
  into dup_report
  from (
    select format('duplicate payment_id "%s" on rows [%s]', lower(btrim(payment_id)), string_agg(id::text, ', ')) as issue
    from public.event_registrations
    where payment_id is not null and btrim(payment_id) <> ''
    group by lower(btrim(payment_id))
    having count(*) > 1
    union all
    select format('cross-column UTR "%s" collides between row %s and row %s', lower(btrim(a.upi_transaction_ref)), a.id, b.id) as issue
    from public.event_registrations a
    join public.event_registrations b
      on a.id <> b.id
     and a.upi_transaction_ref is not null
     and b.payment_id is not null
     and lower(btrim(a.upi_transaction_ref)) = lower(btrim(b.payment_id))
  ) conflicts;

  if dup_report is not null then
    raise exception 'Cannot apply unique UPI index due to existing conflicting records. Resolve manually first: %', dup_report;
  end if;
end;
$$;

-- 2. Enforce case-insensitive DB-level uniqueness on BOTH UTR storage columns
-- Note: event_registrations_upi_ref_unique already exists from 20261216120000_manual_upi_event_payments.sql;
-- create unique index if not exists avoids duplicate index creation while ensuring presence on fresh installs.
create unique index if not exists event_registrations_upi_ref_unique
  on public.event_registrations (lower(btrim(upi_transaction_ref)))
  where upi_transaction_ref is not null;

create unique index if not exists event_registrations_payment_id_unique_ci
  on public.event_registrations (lower(btrim(payment_id)))
  where payment_id is not null and btrim(payment_id) <> '';

-- 3. Harden registration insert defaults & cross-column UTR DB trigger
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

  -- Never trust caller-supplied payment fields or amounts at registration creation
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
  else
    new.payment_status := 'not_required';
    new.payment_provider := null;
    new.amount_paise := 0;
  end if;

  return new;
end;
$$;

drop trigger if exists event_registration_payment_defaults on public.event_registrations;
create trigger event_registration_payment_defaults
before insert on public.event_registrations
for each row execute function public.prepare_event_registration_payment();

create or replace function public.enforce_unique_cross_column_upi_utr()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  norm_upi text := nullif(upper(btrim(coalesce(new.upi_transaction_ref, ''))), '');
  norm_pay_id text := nullif(btrim(coalesce(new.payment_id, '')), '');
begin
  new.upi_transaction_ref := norm_upi;
  new.payment_id := norm_pay_id;

  if norm_upi is not null then
    if norm_upi !~ '^[A-Z0-9]{8,35}$' or norm_upi ~ '^(.)\1+$' then
      raise exception 'UTR / Transaction Reference ID must be 8–35 valid alphanumeric characters.';
    end if;

    perform pg_advisory_xact_lock(hashtext('upi_utr:' || lower(norm_upi)));

    if exists (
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
  end if;

  if norm_pay_id is not null then
    perform pg_advisory_xact_lock(hashtext('upi_utr:' || lower(norm_pay_id)));

    if exists (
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
  end if;

  return new;
end;
$$;

drop trigger if exists event_registration_upi_ref_guard on public.event_registrations;
create trigger event_registration_upi_ref_guard
before insert or update of upi_transaction_ref, payment_id on public.event_registrations
for each row execute function public.enforce_unique_cross_column_upi_utr();

-- 4. Minimal non-PII submission receipt returned to guest/member callers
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

-- Remove insecure / unused legacy RPC overloads
drop function if exists public.submit_event_upi_utr(uuid, text, integer);
drop function if exists public.submit_event_upi_utr(text, text, text);
drop function if exists public.submit_event_upi_reference(uuid, text, text);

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

  -- Always derive authoritative payable amount from server-side events.entry_fee_paise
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

  -- Always keep status payment_pending here; only verify_event_upi_payment() can transition to paid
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

notify pgrst, 'reload schema';
