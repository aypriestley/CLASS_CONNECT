# Release checklist

- [ ] Configure `SUPABASE_URL` and server-only `SUPABASE_SERVICE_ROLE_KEY` in Vercel.
- [ ] Confirm the existing `cc_*` tables and private `class-connect-files` bucket match the schema reference.
- [ ] Configure `AUTH_SECRET`, `FILE_URL_SECRET`, `CRON_SECRET`, and Paystack secret.
- [ ] Verify the reserved `aypriestley` account has administrator, leader and lifetime VIP status.
- [ ] Verify normal students do not receive a leader gemstone; active leaders do.
- [ ] Test VIP grant durations and lifetime grants.
- [ ] Test Paystack verification and webhook signature validation in test mode.
- [ ] Test private PDF and voice upload/download authorization.
- [ ] Confirm `/api/cleanup-messages` removes only messages older than 60 days and their eligible unreferenced attachments.
- [ ] Confirm the Vercel deployment has no more than 11 actual serverless functions.
- [ ] Run `npm test` and a production deployment build.
