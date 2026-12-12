# CLASS CONNECT premium interface and backend revision

- Retained the existing normal and VIP interface system, leader gemstone distinction, and administrator console.
- Replaced application persistence with the existing Supabase tables and private `class-connect-files` Storage bucket.
- Removed the former GitHub JSON/file storage integration and Stripe references.
- Kept Paystack as the sole payment provider; verified VIP transactions are tracked in `cc_vip_payments`.
- Consolidated Vercel API handlers behind one catch-all serverless entry point while preserving endpoint paths.
- Kept the 60-day message and eligible-attachment cleanup route.

Static source tests and syntax checks are available. Live Supabase schema validation, real Paystack tests, Vercel deployment inventory and browser end-to-end tests still require the owner's environment credentials and deployment.
