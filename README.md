# INNOVANTA

The INNOVANTA website is a React 19, TypeScript and Vite application. Public pages retain their built-in content when Supabase is not configured; authentication, the admin dashboard and live content require a configured Supabase project.

## Local development

```sh
npm install
cp .env.example .env.local
```

Set the following values in `.env.local`:

```dotenv
VITE_FORMSPREE_ID=your_form_id
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-or-publishable-key
```

The Supabase URL and anon/publishable key are public browser credentials; database access is restricted by row-level security (RLS). Never put a `service_role` key, database password or other secret in a `VITE_` variable or frontend code. `.env.local` is ignored by Git. Restart Vite after changing environment variables.

Start the site with `npm run dev`. Check changes with `npm run build` and `npm run lint`.

## Supabase setup

1. Create a Supabase project and copy its project URL and anon/publishable key into `.env.local`.
2. Apply the SQL files in `supabase/migrations/` in filename order using the Supabase SQL Editor (or a trusted Supabase CLI workflow). The migrations create the schema, RLS policies and event-media Storage bucket, then seed the existing event, project and opportunity placeholder content. Review each migration before applying it. They have not been run against a live project as part of this repository change.
3. In Supabase Authentication settings, set the site URL to the deployed site origin and add the local and production callback URLs to the allowed redirect URLs. Authentication links use `/login?verified=1` for email verification and `/reset-password` for password recovery.
4. Configure `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_FORMSPREE_ID` in the Vercel project’s environment variables for each required environment, then redeploy the frontend.
5. Visit `/signup` to create a member account. New profiles are assigned `member` by the database trigger. Visit `/login` to sign in and `/admin` to access the dashboard after an administrator has promoted an account.

### Securely creating the first admin

There is deliberately no admin-registration page or client-side role editor. Create and verify the intended account through `/signup`, then use the Supabase SQL Editor with a trusted project-owner account to inspect and promote that exact profile:

```sql
select id, email, role
from public.profiles
where lower(email) = lower('admin@example.com');

update public.profiles
set role = 'admin'
where id = 'REPLACE-WITH-THE-VERIFIED-USER-UUID'
  and lower(email) = lower('admin@example.com')
returning id, email, role;
```

Confirm the returned UUID and email before running the update. Keep this operation in the trusted Supabase administrative environment; never expose elevated database credentials or perform role changes from browser code. RLS policies check the database profile role, so hiding the admin route in the UI is not the security boundary.

## Data, privacy and authorization

- Public events, published projects and opportunity listings are read from Supabase when configured. Static site content remains the fallback if Supabase is not configured or a public content fetch fails.
- The Contact and Collaborate forms keep their existing Formspree submission and also save an admin-inbox copy to Supabase when configured. The user-facing success view reports if the copy could not be saved; a successful Formspree submission is not silently discarded. Form copy explains this dual-write behavior. Supabase enquiry tables are private to admins under RLS.
- Do not collect unnecessary sensitive personal information in public form messages. Define and follow an appropriate retention/deletion policy for enquiries before production use.
- Members can read their own profile and applications. Admin-only dashboard operations are additionally enforced by RLS. Profile role changes are not granted to normal clients.
- Event-gallery uploads use the public `event-media` bucket and are limited to JPG, PNG and WebP files up to 5 MB. Only admins may upload or remove objects; anyone can read gallery media. Do not upload private or sensitive images.

## Manual verification checklist

Run these checks against a non-production Supabase project before release:

1. Sign up, verify the email, sign in, refresh to confirm the session persists, and sign out.
2. Test forgotten-password email and the `/reset-password` flow.
3. Confirm an ordinary member cannot open `/admin` and cannot read or alter another member’s profile/application or private enquiries.
4. Promote a test account through the trusted procedure above; confirm the admin dashboard loads, summary counts and tables display live records, and authorized CRUD/status changes persist.
5. Confirm anonymous clients can read only published public content and can submit (but not read) Contact/Collaborate enquiries.
6. Exercise event, project and opportunity create/edit/delete workflows, search, filters, pagination, and empty/error/loading states. Confirm RLS rejects unauthorized writes even if attempted outside the UI.
7. Test gallery uploads, removal and public viewing with both admin and member accounts.
8. Submit both forms and confirm Formspree receives the submission and the corresponding Supabase admin-inbox record appears; test the visible archive-failure state as well.

No Supabase migrations are automatically deployed by the frontend build. Review and apply them deliberately to the intended project.
