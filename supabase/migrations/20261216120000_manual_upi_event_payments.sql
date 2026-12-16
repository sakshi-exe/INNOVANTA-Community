-- Manual UPI event payments for INNOVANTA.
-- Public submissions record a transaction reference only; an admin must verify bank credit.

alter table public.events
  add column if not exists entry_fee_paise integer not null default 0
  check (entry_fee_paise >= 0);

alter table public.event_registrations
  add column if not exists upi_transaction_ref text,
  add column if not exists payment_submitted_at timestamptz,
  add column if not exists payment_reviewed_at timestamptz,
  add column if not exists payment_reviewed_by uuid references public.profiles(id) on delete set null;

create unique index if not exists event_registrations_upi_ref_unique
  on public.event_registrations (lower(btrim(upi_transaction_ref)))
  where upi_transaction_ref is not null;

create or replace function public.prepare_event_registration_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare fee integer;
begin
  select entry_fee_paise into fee from public.events where id = new.event_id;
  if coalesce(fee, 0) > 0 then
    new.payment_status := 'payment_pending';
    new.payment_provider := 'upi_manual';
    new.amount_paise := fee;
    new.currency := 'INR';
  else
    new.payment_status := 'not_required';
    new.payment_provider := null;
    new.amount_paise := 0;
    new.currency := 'INR';
  end if;
  return new;
end;
$$;

drop trigger if exists event_registration_payment_defaults on public.event_registrations;
create trigger event_registration_payment_defaults
before insert on public.event_registrations
for each row execute function public.prepare_event_registration_payment();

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
declare result public.event_registrations%rowtype;
begin
  if p_transaction_ref is null
    or char_length(btrim(p_transaction_ref)) < 8
    or char_length(btrim(p_transaction_ref)) > 80
    or btrim(p_transaction_ref) !~ '^[A-Za-z0-9-]+$' then
    raise exception 'Enter a valid UPI transaction reference (8–80 letters or digits).';
  end if;

  update public.event_registrations
    set upi_transaction_ref = upper(btrim(p_transaction_ref)),
        payment_submitted_at = now()
    where id = p_registration_id
      and lower(btrim(attendee_email)) = lower(btrim(p_email))
      and payment_status = 'payment_pending'
      and upi_transaction_ref is null
      and status <> 'cancelled'
    returning * into result;

  if not found then
    raise exception 'Registration not found, already submitted, or not awaiting payment.';
  end if;
  return result;
exception when unique_violation then
  raise exception 'This UPI transaction reference has already been submitted.';
end;
$$;

revoke all on function public.submit_event_upi_reference(uuid, text, text) from public;
grant execute on function public.submit_event_upi_reference(uuid, text, text) to anon, authenticated;

create or replace function public.review_event_upi_payment(
  p_registration_id uuid,
  p_approve boolean
)
returns public.event_registrations
language plpgsql
security definer
set search_path = ''
as $$
declare result public.event_registrations%rowtype;
begin
  if not (select public.is_admin()) then
    raise exception 'Admin access is required to review event payments.';
  end if;

  update public.event_registrations
    set payment_status = case when p_approve then 'paid'::public.event_payment_status else 'failed'::public.event_payment_status end,
        paid_at = case when p_approve then now() else null end,
        payment_reviewed_at = now(),
        payment_reviewed_by = (select auth.uid())
    where id = p_registration_id
      and payment_status = 'payment_pending'
      and upi_transaction_ref is not null
    returning * into result;

  if not found then
    raise exception 'No submitted pending payment was found for review.';
  end if;
  return result;
end;
$$;

revoke all on function public.review_event_upi_payment(uuid, boolean) from public, anon;
grant execute on function public.review_event_upi_payment(uuid, boolean) to authenticated;

create or replace function public.check_in_event_attendee(p_ticket_code uuid)
returns public.event_registrations
language plpgsql security definer set search_path = ''
as $$
declare registration_record public.event_registrations%rowtype;
begin
  if not (select public.is_admin()) then raise exception 'Admin access is required to check in attendees.'; end if;
  select * into registration_record from public.event_registrations where ticket_code = p_ticket_code for update;
  if not found then raise exception 'No attendee was found for this ticket.'; end if;
  if registration_record.status = 'cancelled' then raise exception 'A cancelled registration cannot be checked in.'; end if;
  if registration_record.payment_status not in ('not_required', 'paid') then
    raise exception 'Payment is not verified. This attendee cannot be checked in.';
  end if;
  if registration_record.status <> 'checked_in' then
    update public.event_registrations set status = 'checked_in', checked_in_at = now(), checked_in_by = (select auth.uid())
    where id = registration_record.id returning * into registration_record;
  end if;
  return registration_record;
end;
$$;

create or replace function public.set_event_attendee_check_in(p_registration_id uuid, p_checked_in boolean)
returns public.event_registrations
language plpgsql security definer set search_path = ''
as $$
declare registration_record public.event_registrations%rowtype;
begin
  if not (select public.is_admin()) then raise exception 'Admin access is required to update attendee check-in.'; end if;
  if p_checked_in and exists (
    select 1 from public.event_registrations
    where id = p_registration_id and payment_status not in ('not_required', 'paid')
  ) then raise exception 'Payment is not verified. This attendee cannot be checked in.'; end if;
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
