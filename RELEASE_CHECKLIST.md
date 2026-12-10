# Release checklist
- [ ] Main app repository connected to Vercel.
- [ ] Separate private GitHub storage repository exists.
- [ ] `STORAGE_PROVIDER`, `GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_BRANCH`, `GITHUB_TOKEN`, `AUTH_SECRET`, `FILE_URL_SECRET` configured in Vercel.
- [ ] `/api/health` returns `ok: true`.
- [ ] Register/login/session/logout/account deletion tested.
- [ ] PDF and voice-note upload/download tested.
- [ ] Confirm private repo remains private and secrets are not exposed.
- [ ] Confirm local-only class content limitations are communicated.


Private-message read receipts: outgoing messages display “Seen” after the other participant opens the conversation. This applies only to private student–leader messages; there is no read receipt in general class chat or the leaders lounge. The receipt uses the shared dmRead timestamp stored with the class data in GitHub.
- [ ] Add `CRON_SECRET` as a Vercel environment variable (random, private, at least 32 characters) before deploying the 60-day retention job.
- [ ] After deployment, verify the daily `/api/cleanup-messages` Cron Job is registered and returns a successful run in Vercel Cron logs. It removes messages older than 60 days from general chat, private representative messages, leaders lounge, and group chats, and deletes associated stored PDF/voice attachments when no remaining message references them.
- [ ] Confirm `/api/health` reports `messageRetentionConfigured: true` after adding `CRON_SECRET`.
- [ ] Remember: daily cleanup removes messages from current storage records and their unused attachments; GitHub commit history may retain older JSON versions.
