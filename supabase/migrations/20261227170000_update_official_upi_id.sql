-- Update the official INNOVANTA UPI collection ID in public.site_settings.
-- Keeps event pricing, RLS policies (Admins manage site settings), and payment guards intact.

insert into public.site_settings (key, value)
values (
  'upi_payment_config',
  jsonb_build_object(
    'upiId', 'thakaretushar5260-3@oksbi',
    'payeeName', 'INNOVANTA'
  )
)
on conflict (key) do update
set value = excluded.value;
