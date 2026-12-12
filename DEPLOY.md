# CLASS CONNECT deployment

## Required setup

Use the existing Supabase project and existing tables. The server expects the columns in the supplied schema reference. Do not create duplicate tables. Keep `class-connect-files` private and ensure its allowed MIME types and size limit match the supplied schema.

Configure these Vercel environment variables:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (server-only)
- `AUTH_SECRET` (32+ random characters)
- `FILE_URL_SECRET` (different 32+ random characters)
- `PAYSTACK_SECRET_KEY` (Paystack test key for testing; live key only after validation)
- `CRON_SECRET` (32+ random characters)
- `ADMIN_SETUP_KEY` (only needed if first-time administrator registration is still required)

Deploy the source repository to Vercel. The API is dispatched by `api/[...path].js`; existing API URLs remain available. The Vercel cron remains `/api/cleanup-messages` at `0 2 * * *` (02:00 UTC / 03:00 Nigeria time).

## Paystack

Configure the Paystack webhook URL as `https://YOUR-DOMAIN/api/paystack-webhook`. Keep `PAYSTACK_SECRET_KEY` on the server only. The webhook validates the signature and independently verifies the transaction with Paystack. Checkout return verification is also server-side. Verified payments are recorded in `cc_vip_payments`.

## Administrator

The reserved username `aypriestley` is enforced server-side as the permanent administrator, active leader and lifetime VIP. The administrator can grant VIP by username for a validated duration or lifetime. Do not grant administrator privileges from client-side state.

## Before live launch

- Confirm all nine database tables and the private Storage bucket exist with the expected columns.
- Verify service-role permissions and RLS behavior.
- Test all API methods and the Paystack webhook with test credentials.
- Inspect Vercel's Functions tab and confirm the catch-all deploys as one function.
- Test scheduled cleanup against old test messages and confirm only expired messages and their unreferenced attachments are removed.
- Never test destructive cleanup against real users' messages without a backup.
