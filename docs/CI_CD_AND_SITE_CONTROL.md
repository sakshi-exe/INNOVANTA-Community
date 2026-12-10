# CI/CD & Site Control Maintainer Guide

## 1. Pull Request & Main CI Checks

Workflow: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)

Runs automatically on every `pull_request` and every `push` to `main`, with branch/PR concurrency cancellation so outdated runs stop immediately when new commits are pushed.

* **`quality-and-build`** (Node 22 + npm cache):
  1. `npm ci`
  2. `npm run lint` (`oxlint`)
  3. `npx tsc -b --noEmit` (strict TypeScript project check)
  4. `npm test` (`vitest run`)
  5. `npm run build` (`tsc -b && vite build`)
* **`supabase-sql-check`**:
  * Verifies that all files in `supabase/migrations/` follow `YYYYMMDDHHMMSS_name.sql` and are non-empty.
  * Verifies that all files in `supabase/proposals/` follow lowercase `snake_case.sql` and are non-empty.
  * Runs without live Supabase credentials.

---

## 2. Site Control & Emergency Kill Switches

Feature resolution follows strict precedence in [`src/lib/siteControl.ts`](../src/lib/siteControl.ts):

1. **Environment Variable Kill Switch (`Env`)** — highest priority (`VITE_DISABLE_<FLAG_KEY>=true`)
2. **Supabase Remote Flags (`Supabase`)** — `public.site_feature_flags` table (live Realtime sync when configured)
3. **Browser Override (`Local`)** — `localStorage` key `innovanta-site-control-v1`
4. **Safe Defaults (`Default`)** — `true` for all features, `false` for `maintenanceMode`

All guarded sections and widgets are wrapped in [`FeatureBoundary`](../src/components/FeatureBoundary.tsx), which either renders `null` (for optional widgets like `introSplash`, `blueprintCanvas`, `globalSearch`, `siteAssistant`, `eventGallery`) or a clean fallback notice, and catches runtime errors so a single failing module never crashes the whole app.

### Option A — Admin Panel (Instant Local / Supabase Toggle)
1. Sign in as an Admin and open **`/admin`**.
2. In the **Club Control** (`overview`) tab, scroll to **Site Control & Kill Switches**.
3. Click **Turn off** / **Turn on** on any feature (or activate **Maintenance Mode** — `/admin` and auth routes stay accessible so admins can turn it back off).
4. Use **Reset to defaults** to clear overrides.

### Option B — Vercel Environment Variables (Emergency Code-Free Kill Switch)
1. Open your Vercel project **Settings → Environment Variables**.
2. Add `VITE_DISABLE_<FLAG_KEY>=true` (camelCase or `UPPER_SNAKE_CASE`, e.g. `VITE_DISABLE_EVENTS=true`, `VITE_DISABLE_SITE_ASSISTANT=true`, `VITE_DISABLE_EVENT_GALLERY=true`; see [`.env.example`](../.env.example)).
3. Trigger a redeploy in Vercel so Vite injects the updated `VITE_*` variable into the client bundle.
   * Note: `VITE_DISABLE_MAINTENANCE_MODE=true` forces Maintenance Mode **off**; leave it unset or `false` to control Maintenance Mode from Supabase or `/admin`.

---

## 3. Live Error Detection & Code Diagnostics

### In-App Diagnostics (`/admin` → Club Control → Function Health Checks & Error Log)
* **Automatic Crash Capture**: Every `FeatureBoundary` and global `window.error` / `unhandledrejection` listener logs structured errors (route, feature key, error message, stack trace, and occurrence count) into [`src/lib/siteDiagnostics.ts`](../src/lib/siteDiagnostics.ts) with JWT/Bearer redaction.
* **One-Click Kill Switch on Errors**: Each logged runtime error or failed health check renders a direct **Disable `<feature>`** button right beside the error so admins can immediately isolate a broken feature without touching code.
* **Live System & Function Checks**: Click **Run Health Checks** in `/admin` to probe `localStorage` integrity, active kill switches, Turnstile env setup, Supabase Auth, core tables (`events`, `projects`, `opportunities`, `community_teams`, `community_members_public`, `site_feature_flags`), and the `event-media` storage bucket.
* **Copy Debug Report**: Exports a ready-to-share plain-text summary of health check results and recent stack traces.

### Local All-in-One Code Doctor (`npm run check`)
Run `npm run check` (`scripts/doctor.mjs`) locally before opening a PR to run env checks, SQL migration/proposal checks, `oxlint`, `tsc -b --noEmit`, `vitest run`, and `vite build` with an actionable summary of any failing files and fix hints.

---

## 4. Activating Supabase Backend Deployment (`deploy-backend.yml`)

Workflow: [`.github/workflows/deploy-backend.yml`](../.github/workflows/deploy-backend.yml)

Triggers on pushes to `main` touching `supabase/**` or via manual **Actions → Deploy Supabase Backend → Run workflow**.

If `SUPABASE_ACCESS_TOKEN` or `SUPABASE_PROJECT_REF` is not set, the workflow logs a skip notice and exits `0` cleanly without failing CI.

When your Supabase project is ready, add these **GitHub Repository Secrets** (**Settings → Secrets and variables → Actions**):

| Secret Name | Purpose |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | Personal/CI access token for `supabase link` and `supabase functions deploy` |
| `SUPABASE_PROJECT_REF` | Target Supabase project reference ID (e.g., `abcdefghijklmnopqrst`) |
| `SUPABASE_DB_PASSWORD` | Database password used by `supabase link` and `supabase db push` |

To apply the Site Control database schema when ready, promote [`supabase/proposals/site_feature_flags_proposal.sql`](../supabase/proposals/site_feature_flags_proposal.sql) into `supabase/migrations/<timestamp>_site_feature_flags.sql`.
