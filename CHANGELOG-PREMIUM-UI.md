# Premium UI/UX transformation

## Changed
- Full CSS rewrite (bright glass design system, light + dark), self-hosted DM Sans (CSP-safe).
- Redesigned: landing, auth, home, shell (dock/sidebar/topbar), chat, account, leader/admin tiles, new VIP page (/vip).
- VIP identity (Aurora/Royal/Ember/Starlight): gem + decorative name + VIP tag + gradient message container + avatar ring, visible to everyone.
- Server: one account cannot be both Student and Leader (api/auth.js); leader-only areas protected (api/class-data.js). Admin aypriestley exempt.
- Contact priestleyayeni@gmail.com shown on landing, auth, account and VIP pages.
- Dev harness scripts/dev-server.mjs and tests scripts/test-roles.mjs (in-memory GitHub/Paystack stand-ins; not for production).
## Not tested live
Real GitHub storage, Vercel deployment and real Paystack were not exercised.
