-- Prevent an admin from approving their own event registration payment across all
-- email and phone identifiers tied to auth.uid(), while keeping rejection allowed
-- and preserving all existing UPI/UTR/ticket security guarantees.
-- Also explicitly enforce least-privilege EXECUTE permissions on verification and trigger functions.

create or replace function public.verify_event_upi_payment(
  p_registration_id uuid,
  p_action text
)
returns public.event_registrations
language plpgsql
security definer
set search_path = ''
as $function$
declare
  registration_record public.event_registrations%rowtype;
  submitted_ref text;
  event_fee_paise integer;
  authoritative_amount_paise integer;
  reviewer_uid uuid;
  reg_email text;
  reg_phone_digits text;
  reg_phone_last10 text;
  is_self_approval boolean := false;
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
    reviewer_uid := (select auth.uid());
    reg_email := nullif(lower(btrim(coalesce(registration_record.attendee_email, ''))), '');
    reg_phone_digits := regexp_replace(coalesce(registration_record.attendee_phone, ''), '[^0-9]', '', 'g');
    reg_phone_last10 := case
      when char_length(reg_phone_digits) >= 10 and right(reg_phone_digits, 10) !~ '^0+$'
        then right(reg_phone_digits, 10)
      else null
    end;

    if reviewer_uid is not null then
      select (
        (
          reg_email is not null
          and position('@' in reg_email) > 1
          and exists (
            select 1
            from auth.users as au
            where au.id = reviewer_uid
              and nullif(lower(btrim(coalesce(au.email, ''))), '') = reg_email
            union all
            select 1
            from public.profiles as pr
            where pr.id = reviewer_uid
              and nullif(lower(btrim(coalesce(pr.email, ''))), '') = reg_email
            union all
            select 1
            from auth.identities as ai
            where ai.user_id = reviewer_uid
              and nullif(lower(btrim(coalesce(ai.identity_data->>'email', ''))), '') = reg_email
          )
        )
        or (
          reg_phone_last10 is not null
          and exists (
            select 1
            from auth.users as au
            where au.id = reviewer_uid
              and char_length(regexp_replace(coalesce(au.phone, ''), '[^0-9]', '', 'g')) >= 10
              and right(regexp_replace(coalesce(au.phone, ''), '[^0-9]', '', 'g'), 10) !~ '^0+$'
              and right(regexp_replace(coalesce(au.phone, ''), '[^0-9]', '', 'g'), 10) = reg_phone_last10
            union all
            select 1
            from public.profiles as pr
            where pr.id = reviewer_uid
              and char_length(regexp_replace(coalesce(pr.phone, ''), '[^0-9]', '', 'g')) >= 10
              and right(regexp_replace(coalesce(pr.phone, ''), '[^0-9]', '', 'g'), 10) !~ '^0+$'
              and right(regexp_replace(coalesce(pr.phone, ''), '[^0-9]', '', 'g'), 10) = reg_phone_last10
          )
        )
      )
      into is_self_approval;
    end if;

    if coalesce(is_self_approval, false) then
      raise exception 'Admins cannot approve their own event payment. Another verified admin must review it.';
    end if;

    if submitted_ref = ''
      or submitted_ref !~ '^[A-Z0-9]{8,35}$'
      or submitted_ref ~ '^(.)\1+$' then
      raise exception 'Cannot approve payment without a valid UPI transaction reference / UTR number.';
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
      upi_transaction_ref = coalesce(nullif(upper(btrim(upi_transaction_ref)), ''), submitted_ref),
      payment_id = coalesce(nullif(upper(btrim(payment_id)), ''), submitted_ref),
      amount_paise = authoritative_amount_paise,
      paid_at = now(),
      payment_reviewed_at = now(),
      payment_reviewed_by = reviewer_uid,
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
$function$;

revoke all on function public.verify_event_upi_payment(uuid, text) from public, anon;
grant execute on function public.verify_event_upi_payment(uuid, text) to authenticated, service_role;

revoke execute on function public.enforce_unique_cross_column_upi_utr() from public, anon, authenticated;
revoke execute on function public.prepare_event_registration_payment() from public, anon, authenticated;
