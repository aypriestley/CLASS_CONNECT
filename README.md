# CLASS CONNECT

**One school. Every class. Connected.**

A plain HTML, CSS and JavaScript progressive web app. There is no frontend build step. Vercel serves the static app and its serverless API routes.

## Architecture in this release

- **Supabase Auth:** email/password authentication, verified-email sign-up, session restore, sign-out and profile provisioning. The username remains the public identity.
- **Supabase Database:** the SQL schema defines the relational data model and row-level security policies. The schema must be applied and tested in a real Supabase project before launch.
- **Private GitHub repository:** PDFs and voice notes are uploaded through authenticated Vercel API routes. The GitHub token is server-side only. The app requests a short-lived download URL only after the API checks the caller's Supabase session and database file permissions.
- **Vercel:** static hosting and the server-side API boundary.

## Important release status

**Authentication and private-file service are wired in the source. Full application data synchronisation is not finished.** The existing screens still work with the app's in-memory data model and an account-scoped local cache on the current device. Messages, announcements, resources, assignments, answers, timetable entries, group membership and notifications are not yet being read from and written to their Supabase tables as a complete cross-device repository; they are not real shared class records yet.

This archive is a backend-integration/prelaunch build suitable for technical review and a controlled demonstration after configuration. It is **not ready for a public student rollout** until the remaining database repository, Realtime, account recovery/deletion, live SQL/RLS checks and multi-device acceptance tests are complete. Do not enter real student or sensitive academic data before then.

## Local checks

Requires Node.js 18 or newer.

```bash
npm test
python3 -m http.server 8123
```

Open `http://localhost:8123`. Python's server serves the static frontend only. The `/api/*` endpoints need Vercel deployment or `vercel dev`.

```bash
npm run audit       # static source checks; not a penetration test
npm run test:api    # mocked/offline API checks
```

No local test can prove that the SQL executes in your Supabase project or that a private GitHub repository is configured correctly. Follow `DEPLOY.md` and `RELEASE_CHECKLIST.md`.

## Deploy

See `DEPLOY.md` for the exact Supabase, GitHub and Vercel setup. The main frontend repository and the private file repository must be separate:

1. `class-connect` — application source, deployed on Vercel.
2. `class-connect-private-files` — private repository containing user-uploaded PDFs and voice notes only.

Never commit `.env`, `SUPABASE_SERVICE_ROLE_KEY`, `GITHUB_TOKEN` or `FILE_URL_SECRET`. The GitHub token and Supabase service-role key must be Vercel server environment variables only.

## GitHub file constraints

- Maximum PDF or voice-note size: **2.5 MiB per file**.
- Accepted types: PDF and supported audio formats (WebM, Ogg, MP4/M4A, MPEG, WAV and AAC).
- Each upload creates a GitHub Contents API commit and a private metadata record in Supabase.
- Files are not copied into the browser's persistent IndexedDB cache when GitHub mode is enabled.
- Signed download links are short-lived bearer links. Do not post them publicly.
- GitHub is acceptable for a limited pilot or prototype, not high-volume media delivery. Monitor repository size, API rate limits and download volume. Consider moving media storage to object storage as usage grows.

## File map

- `index.html`, `css/`, `js/`, `icons/`, `boot/` — browser app and PWA.
- `js/core/auth.js` — Supabase Auth client and profile hydration.
- `js/core/remote.js` — same-origin private-file API client.
- `api/` — Vercel server-only config, authenticated upload/download and health endpoints.
- `supabase/schema.sql` — schema, RLS policies and registration/file metadata functions.
- `scripts/` — static audit and offline API tests.
- `DEPLOY.md` — deployment instructions.
- `BACKEND_COMPLETION.md` — remaining cross-device database work.
- `PITCH_CHECKLIST.md` and `RELEASE_CHECKLIST.md` — honest demo and go-live test plans.
