# INNOVANTA — UPI Payment & QR Ticket Migration Guide

## Root Cause of `PGRST202` ("payment migration has not been applied")

Production currently has only the legacy 3-argument function from `20261216120000_upi_qr_payments.sql`:

- Old production signature: `public.submit_event_upi_utr(p_ticket_code uuid, p_utr text, p_amount_paise integer)`
- Current frontend signature: `public.submit_event_upi_utr(p_ticket_code uuid, p_email text, p_utr text, p_expected_amount_paise integer)`

Because `.github/workflows/deploy-backend.yml` previously hit an IPv6 connection failure (`db.<project-ref>.supabase.co:5432`) during `supabase db push --remote`, the corrective migrations (`20261225003000` and `20261225013000`) were never applied to production Supabase. PostgREST rejects the 4-argument call with `PGRST202`.

---

## Step-by-Step Deployment via Supabase Dashboard SQL Editor

Verify you are inside the Supabase project matching your Vercel `VITE_SUPABASE_URL` before running SQL.

1. Open **Supabase Dashboard → SQL Editor → New query**.
2. Copy the **entire** contents of `supabase/migrations/20261225003000_fix_upi_qr_payment_security.sql` and click **Run**.
   - If pre-flight duplicate audit raises an exception citing conflicting registration IDs, inspect those rows in `public.event_registrations` manually and re-run without deleting attendee data.
3. Open a second **New query**, copy the **entire** contents of `supabase/migrations/20261225013000_ticket_activation_and_checkin_gate.sql`, and click **Run**.
   - Both scripts end with `notify pgrst, 'reload schema';` so PostgREST immediately clears cached RPC metadata.
4. *(Recommended if using Supabase CLI later)* Record both applied versions in CLI history or add your **IPv4 Session Pooler** connection string as GitHub secret `SUPABASE_DB_URL`:
   ```bash
   supabase migration repair --status applied 20261225003000 20261225013000
   ```

---

## Verification SQL Queries (Run After Applying)

```sql
-- 1. Confirm expected columns on public.event_registrations and public.events
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and (
    (table_name = 'events' and column_name = 'entry_fee_paise')
    or (table_name = 'event_registrations' and column_name in (
      'upi_transaction_ref',
      'payment_submitted_at',
      'payment_reviewed_at',
      'payment_reviewed_by',
      'ticket_active',
      'ticket_issued_at',
      'amount_paise',
      'payment_id'
    ))
  )
order by table_name, column_name;

-- 2. Confirm exact RPC signatures, argument types, and least-privilege permissions
select
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as identity_arguments,
  pg_catalog.pg_get_function_result(p.oid) as return_type,
  has_function_privilege('anon', p.oid, 'execute') as anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'execute') as authenticated_can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'submit_event_upi_utr',
    'verify_event_upi_payment',
    'review_event_upi_payment',
    'check_in_event_attendee',
    'set_event_attendee_check_in',
    'lookup_event_ticket_status',
    'get_my_event_passes',
    'submit_event_upi_reference'
  )
order by p.proname, identity_arguments;
```

### Expected Query Results
- `submit_event_upi_utr`: `p_ticket_code uuid, p_email text, p_utr text, p_expected_amount_paise integer` (`anon = true`, `authenticated = true`) — old 3-arg overload absent
- `verify_event_upi_payment`: `p_registration_id uuid, p_action text` (`anon = false`, `authenticated = true`)
- `review_event_upi_payment`: `p_registration_id uuid, p_approve boolean` (`anon = false`, `authenticated = true`)
- `check_in_event_attendee`: `p_ticket_code uuid` (`anon = false`, `authenticated = true`)
- `set_event_attendee_check_in`: `p_registration_id uuid, p_checked_in boolean` (`anon = false`, `authenticated = true`)
- `lookup_event_ticket_status`: `p_ticket_code uuid, p_email text` (`anon = true`, `authenticated = true`)
- `get_my_event_passes`: *(no args)* (`anon = false`, `authenticated = true`)
- `submit_event_upi_reference`: **0 rows** (dropped)
