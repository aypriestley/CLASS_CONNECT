# CLASS CONNECT — Supabase + private GitHub + Vercel deployment

This guide configures the Auth and private-file integration. It does not complete the remaining cross-device content repository. Do not invite real classes until the release gates in `RELEASE_CHECKLIST.md` pass.

## A. Create the two GitHub repositories

### 1. Application repository

Create a repository named `class-connect` for the app source. It can be private. Upload the contents of this `classconnect` project folder so that `index.html`, `api/`, `css/`, `js/`, `icons/`, `boot/` and `vercel.json` are at the repository root.

Do not upload a real `.env` file or any secret values.

### 2. Private file repository

Create a **separate private** GitHub repository named `class-connect-private-files`. Initialise it with a README so its default branch exists. The default branch should be `main` unless you plan to set `GITHUB_BRANCH` to another branch.

This repository is for user-uploaded PDFs and voice notes only. Do not use it to host the app source. Do not make it public.

Create a GitHub **fine-grained personal access token** for the account or organisation that owns the private file repository:

- Repository access: **Only select repositories** → `class-connect-private-files`.
- Repository permissions: **Contents: Read and write**.
- Do not grant unrelated repository, organisation, workflow or administration permissions.
- Set an expiry and record a reminder to rotate it.

The token is a server secret. Never paste it into browser code, the app repository, screenshots or chat.

## B. Create and configure Supabase

1. Create a new Supabase project for CLASS CONNECT. Use a fresh project; do not run this schema over an existing production database.
2. In Supabase **SQL Editor**, open `supabase/schema.sql`, paste the complete file and run it.
3. Stop if the editor reports any error. Do not continue with a partially created schema. Resolve the error, reset the empty test project if needed, and rerun the complete file.
4. In **Project Settings → API**, copy the Project URL and the publishable key (or legacy anon key). Also copy the service-role secret for the Vercel-only environment variable. Never expose the service-role secret to the browser.
5. In **Authentication → URL Configuration**, set the Site URL to the final HTTPS Vercel domain. Add the Vercel preview/production redirect URLs you actually use to the allowed redirect list. The app returns users to the site root after email confirmation.
6. Enable email confirmation for sign-up. Test one signup and verify that the confirmation email returns to the correct deployed domain. Configure a reliable custom SMTP sender before inviting a real class; default/test email delivery is not a production mail service.
7. Check that the schema created the expected tables, views, functions, grants and RLS policies. The SQL file is supplied but has not been executed against your live project by this package build.

Supabase login is **email + password**. The user's chosen username is their public CLASS CONNECT identity. The email is required for authentication and verification; it should not be displayed as the public username.

## C. Deploy the app to Vercel

1. Import the `class-connect` app repository into Vercel.
2. Framework preset: **Other**.
3. Root directory: the folder containing `index.html` and `vercel.json` (repository root if you uploaded the folder contents as instructed).
4. Build command: leave blank.
5. Output directory: `.`.
6. Install command: leave blank. There is no frontend build step.
7. Add the following environment variables in Vercel Project Settings → Environment Variables. Add them for the environments you intend to use (Production and Preview as appropriate).

| Variable | Value |
|---|---|
| `STORAGE_PROVIDER` | `github` |
| `REQUIRE_AUTH` | `true` |
| `SUPABASE_URL` | Your Supabase Project URL |
| `SUPABASE_ANON_KEY` | Your Supabase publishable key or legacy anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role secret — server only |
| `GITHUB_OWNER` | Owner username or organisation for the private file repository |
| `GITHUB_REPO` | `class-connect-private-files` |
| `GITHUB_BRANCH` | `main` (or the private repository's actual default branch) |
| `GITHUB_TOKEN` | Fine-grained token limited to this one private repository, Contents read/write |
| `FILE_URL_SECRET` | A new random secret with at least 32 characters |

Generate `FILE_URL_SECRET` locally with a secure password generator or a command such as `openssl rand -hex 32`. Do not reuse your Supabase or GitHub token as this secret. Do not commit these values to the app repository.

8. Save the variables and redeploy the Vercel project. Vercel serverless functions read the private variables only on the server; `/api/config` exposes only the Supabase project URL and browser-safe publishable/anon key.

## D. Verify configuration before using the app

Open `https://YOUR-VERCEL-DOMAIN/api/health`. It should return HTTP 200 with `ok: true`, `provider: "github"`, `storageReady: true`, `supabaseAuthConfigured: true`, and an empty `missing` list.

This endpoint checks that required environment variables exist; it does **not** prove that the Supabase schema, GitHub token, branch, upload or download permissions work.

Then perform this real integration test:

1. Register a test Founding Leader with a verified email.
2. Sign in and complete the leader/community setup flow. Publish the test community if the UI asks for it.
3. Register a second test Student with a different verified email and join that published community.
4. Upload a small non-sensitive PDF in the class channel and a short voice note. Keep each under 2.5 MiB.
5. Confirm that both files appear in the private GitHub repository under `uploads/<community UUID>/<owner UUID>/...`.
6. Confirm that the `file_objects` table receives corresponding metadata rows, with no repository path exposed to the browser.
7. Retrieve each file from the app as an authorised user. Attempt to retrieve a private DM file as an unrelated student; it must be denied.
8. Inspect Vercel logs for errors. Do not share tokens or signed download URLs in screenshots.

If an upload reaches GitHub but the metadata insert fails, the API deliberately returns an error rather than reporting success. An orphan object may need administrator cleanup in the private repository.

## E. Current functionality boundary — read before publishing

The following parts are implemented in this build: Supabase Auth sign-up/sign-in/session restoration/sign-out, profile creation through `complete_registration`, profile preference/username updates, directory/profile hydration, and the authenticated GitHub file API with Supabase-backed file access metadata.

The current app's nested class-content state is **not yet fully synchronised with Supabase**. The messages, posts, assignments, answers, resources, timetable, groups and notifications still need complete feature-specific database reads/writes and authenticated Realtime subscriptions. The per-account local cache is only on the current browser/device. Therefore:

- `api/health` green does not mean cross-device operation is complete.
- Do not run a public student launch or store real student records yet.
- Use only test identities and non-sensitive test files while validating this integration.
- Finish `BACKEND_COMPLETION.md` and all of `RELEASE_CHECKLIST.md` before a public rollout.

## F. GitHub file service limits

Each PDF or voice note is limited to 2.5 MiB because the browser sends base64 data through a Vercel Function request body. Do not increase this limit casually; Vercel has a request-body limit for Functions, and base64 increases the size of the request. GitHub Contents API creates a commit for each file and is not a media CDN. Use this only for a small controlled pilot and plan an object-storage migration if uploads or downloads become frequent.
