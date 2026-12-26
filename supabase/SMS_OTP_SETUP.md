# INNOVANTA — Phone OTP & SMS Provider Setup Guide

This project uses **Supabase Phone Auth** paired with the **`send-sms` Auth Hook Edge Function** ([supabase/functions/send-sms/index.ts](./functions/send-sms/index.ts)), supporting both **Twilio** (global) and **MSG91** (India `+91` DLT).

---

## Step 1: Set Edge Function Secrets in Supabase

Open **Supabase Dashboard → Edge Functions → Secrets** (or run `supabase secrets set`) and add:

### Required Webhook Secret (always required)

1. Generate a Standard Webhooks secret in **Supabase Dashboard → Authentication → Hooks → Send SMS Hook → Generate secret** (format: `v1,whsec_...`).
2. Save that exact value as an Edge Function secret:
   - `SEND_SMS_HOOK_SECRET=v1,whsec_...`

### Option A: MSG91 (Recommended for India `+91`)

- `SMS_PROVIDER=msg91`
- `MSG91_AUTH_KEY=<your-msg91-authkey>`
- `MSG91_TEMPLATE_ID=<your-approved-dlt-flow-template-id>`
- `MSG91_OTP_VAR=otp` *(optional; defaults to `otp`, set to match your DLT template variable name such as `var` or `OTP`)*

### Option B: Twilio

- `SMS_PROVIDER=twilio`
- `TWILIO_ACCOUNT_SID=<AC...>`
- `TWILIO_AUTH_TOKEN=<your-auth-token>`
- Set **either**:
  - `TWILIO_MESSAGING_SERVICE_SID=<MG...>` *(recommended)*, **or**
  - `TWILIO_PHONE_NUMBER=<+1...>`

---

## Step 2: Enable the Send SMS Hook & Phone Auth in Supabase

1. Go to **Supabase Dashboard → Authentication → Hooks**.
2. Enable **Send SMS Hook**.
3. Choose **HTTP / Edge Function** → select **`send-sms`**.
4. Paste the generated `v1,whsec_...` secret as the Hook Secret (matching `SEND_SMS_HOOK_SECRET`).
5. Go to **Authentication → Sign In / Providers → Phone**:
   - Enable **Phone provider**.
   - **Disable** *Confirm phone number automatically* (`AUTOCONFIRM` must stay **OFF** so the SMS OTP hook fires!).
   - Recommended **SMS OTP Expiry**: `300` seconds (5 minutes), **Length**: `6`.

---

## Step 3: Verify End-to-End

1. Sign in to INNOVANTA and open `/account` → **Profile & Security** → **Mobile number** → **Add & verify** (or test **Use Mobile OTP** on `/login`).
2. Enter your `+91` (or international) number and click **Send OTP**.
3. Enter the 6-digit SMS code received on your phone to confirm.
4. Confirm in `public.profiles` that `phone` (E.164) and `phone_verified_at` updated and duplicate numbers across accounts are blocked.
