-- INNOVANTA Direct UPI QR + UTR Verification RPCs (0% transaction fee).

create or replace function public.submit_event_upi_utr(
  p_ticket_code uuid,
  p_utr text,
  p_amount_paise integer
)
returns public.event_registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_utr text := btrim(coalesce(p_utr, ''));
  registration_record public.event_registrations%rowtype;
begin
  if clean_utr !~ '^[A-Za-z0-9]{8,35}$' then
    raise exception 'UTR / Transaction Reference ID must be 8-35 alphanumeric characters.';
  end if;

  if p_amount_paise is null or p_amount_paise <= 0 then
    raise exception 'Payment amount must be greater than zero.';
  end if;

  select *
  into registration_record
  from public.event_registrations
  where ticket_code = p_ticket_code
  for update;

  if not found then
    raise exception 'Registration record was not found.';
  end if;

  if registration_record.payment_status = 'paid' then
    return registration_record;
  end if;

  update public.event_registrations
  set
    payment_status = 'payment_pending',
    payment_provider = 'upi_qr',
    payment_id = clean_utr,
    amount_paise = p_amount_paise
  where id = registration_record.id
  returning * into registration_record;

  return registration_record;
exception
  when unique_violation then
    raise exception 'This UTR / Transaction Reference ID has already been submitted for another registration.';
end;
$$;

revoke all on function public.submit_event_upi_utr(uuid, text, integer) from public;
grant execute on function public.submit_event_upi_utr(uuid, text, integer) to anon, authenticated;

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

  if p_action = 'approve' then
    update public.event_registrations
    set
      payment_status = 'paid',
      payment_provider = coalesce(payment_provider, 'upi_qr'),
      paid_at = coalesce(paid_at, now())
    where id = registration_record.id
    returning * into registration_record;
  else
    update public.event_registrations
    set
      payment_status = 'failed',
      paid_at = null
    where id = registration_record.id
    returning * into registration_record;
  end if;

  return registration_record;
end;
$$;

revoke all on function public.verify_event_upi_payment(uuid, text) from public;
grant execute on function public.verify_event_upi_payment(uuid, text) to authenticated;
