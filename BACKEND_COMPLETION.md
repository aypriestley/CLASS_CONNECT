# Backend migration notes

This revision replaces the former file-based backend with Supabase Postgres and private Supabase Storage. Application account, community, class-data, presence, file metadata, leader approval and VIP payment operations are routed through server-side Supabase REST calls using `SUPABASE_SERVICE_ROLE_KEY`.

The API entry point is consolidated at `api/[...path].js`; it dispatches the existing endpoint names and preserves the daily `/api/cleanup-messages` cron URL. Paystack remains the sole payment provider. The VIP payment ledger uses `cc_vip_payments` to avoid applying a verified transaction reference more than once.

`aypriestley` is treated as the reserved administrator in server-side account hydration and receives permanent leader and lifetime VIP status. The existing UI already provides separate leader and VIP insignia; ordinary VIP students do not gain a leader marker.

## Validation boundary

Static audits and JavaScript syntax checks can be run locally. This environment does not contain the user's live Supabase URL/key, Paystack secret, or Vercel deployment. Therefore no claim is made that live schema introspection, live payment verification, actual Vercel function inventory, or production end-to-end testing has succeeded. Before production, confirm the live table schemas match the supplied SQL and run the deployment checklist.
