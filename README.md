# CLASS CONNECT

CLASS CONNECT is a student community application. GitHub is used only to host source code and deployment history. Application records are stored in Supabase Postgres; PDFs and voice notes are stored in the private `class-connect-files` Supabase Storage bucket. Paystack is the only payment provider.

## Backend architecture

- `cc_accounts`: account identity, password hashes, roles, administrator flag, VIP expiry and account metadata.
- `cc_communities`: community identity and descriptive metadata.
- `cc_community_data`: community chats, private-message threads, groups, announcements, assignments, questions, answers, resources, timetables, reports and per-user notification data.
- `cc_leader_approvals`: leader application records (reserved for the approval workflow).
- `cc_dm_presence`: private online/typing presence.
- `cc_files`: private file metadata and Storage object paths.
- `cc_vip_payments`: verified Paystack VIP payment ledger.
- `cc_platform_settings`: platform-wide settings, including the 60-day retention policy.
- `cc_notifications`: notification records (community notification arrays remain in `cc_community_data.notifications` for compatibility with the current client).

The Vercel API uses `SUPABASE_SERVICE_ROLE_KEY` only in server-side code. It must never be exposed as a `VITE_`, `NEXT_PUBLIC_`, or other frontend variable. The Storage bucket must remain private. Class-data responses expose a student's own private-message thread only; leaders need inbox permission to access community threads. Private file links are limited to conversation participants and inbox-authorized leaders.

## Environment variables

Set these in Vercel Project Settings → Environment Variables:

| Variable | Purpose |
|---|---|
| `SUPABASE_URL` | Existing Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase service-role key |
| `AUTH_SECRET` | Random secret of at least 32 characters for session signatures |
| `FILE_URL_SECRET` | Different random secret of at least 32 characters for short-lived file links |
| `PAYSTACK_SECRET_KEY` | Paystack test or live secret key; server only |
| `CRON_SECRET` | Random secret of at least 32 characters for scheduled cleanup |
| `ADMIN_SETUP_KEY` | Optional first-registration key for the reserved `aypriestley` account; at least 24 characters |

Do not add Supabase credentials to frontend code or commit real secrets. `.env.example` contains placeholders only.

## Administrator and VIP

The reserved username `aypriestley` is treated server-side as the founding administrator and receives permanent administrator, leader and lifetime VIP privileges. The account cannot be removed through the platform console. An administrator can grant a registered username VIP for a number of days or for lifetime. Monthly VIP is ₦1,000 and yearly VIP is ₦10,000. VIP is activated only after server-side Paystack verification; verified transactions are recorded in `cc_vip_payments`.

The existing client premium styling distinguishes VIP members from ordinary students. Leader gemstones remain tied to active leader/admin role; a VIP student does not receive a leader gemstone.

## Files

PDF and voice uploads go to the private `class-connect-files` bucket. The server writes metadata to `cc_files` and creates short-lived same-origin download URLs only after checking the signed-in user's community and conversation access. Never make the bucket public.

## Vercel API functions

The API uses a catch-all entry point at `api/[...path].js`. It dispatches the existing `/api/*` URLs to their handler modules in `server/handlers`, preserving client-facing route names and HTTP methods while deploying one Vercel serverless function. The daily cleanup route remains `/api/cleanup-messages` at 02:00 UTC.

## Deployment

1. Confirm the existing Supabase tables and private bucket are present. Do not run a second schema-creation script over an existing database.
2. Configure all required environment variables in Vercel for Preview and Production as appropriate.
3. Deploy this repository to Vercel.
4. Configure the Paystack webhook as `https://YOUR-DOMAIN/api/paystack-webhook`.
5. Verify `/api/health` reports Supabase and Paystack readiness.
6. Test registration/login, community data, private file access, admin grants, checkout and cleanup in a non-production/test account before enabling live payments.

## Important validation note

Local source checks cannot verify the schema or contents of a live Supabase project, live Paystack credentials, Vercel's deployed function inventory, or production browser behavior. Those require the actual project credentials and deployment environment. The SQL provided alongside this project is a schema reference, not proof that the live tables match it.
