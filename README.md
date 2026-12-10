# CLASS CONNECT

CLASS CONNECT uses a private GitHub repository as its storage backend through Vercel server functions. Supabase has been removed.

## What is stored in GitHub
- **Accounts and login:** usernames, password hashes, account roles and class membership are saved in `class-connect-data/accounts.json`. Passwords are scrypt-hashed; raw passwords are never saved.
- **Shared class content:** each class has a shared record at `class-connect-data/communities/<community-id>.json`. This stores general/group/direct chat records, announcements, assignments, questions and answers, timetable entries, resources/categories, class information, reports, group details, community settings and per-user notifications.
- **Files:** PDFs and voice-note uploads are stored in the private repository, with access metadata in `class-connect-data/files.json`.
- **Browser storage:** used only as a temporary/offline cache. GitHub is the shared source of truth. The app loads shared class data after login, saves messages immediately, and checks for other-device updates about every two seconds while the page is visible. Newly received chat messages refresh the open chat without navigation.

## Account behaviour
- Registration and login use username + password. No email address is requested.
- Passwords are stored as scrypt hashes with individual random salts.
- A signed, HTTP-only cookie restores the login when the site is reopened. Logging out clears it.
- A signed-in user can delete their own account. With no email collected, a forgotten password cannot be recovered if the user is already logged out.

## Vercel environment variables
Set these server-side in Vercel (Production, Preview and Development as needed):

| Variable | Value |
|---|---|
| `STORAGE_PROVIDER` | `github` |
| `GITHUB_OWNER` | GitHub account or organisation owning the private storage repo |
| `GITHUB_REPO` | `class-connect-private-files` |
| `GITHUB_BRANCH` | `main` (or the actual default branch) |
| `GITHUB_TOKEN` | Fine-grained token limited to that private repo, Contents read/write |
| `AUTH_SECRET` | Random secret, at least 32 characters |
| `FILE_URL_SECRET` | A different random secret, at least 32 characters |
| `ADMIN_SETUP_KEY` | Private random key (at least 24 characters), used once to create `aypriestley` |

Never put these secrets in frontend code or commit them. The main app repository and private storage repository must be separate.

## Important GitHub storage limits
GitHub is a code-hosting/file API, not a real-time database like the backend used by WhatsApp. This implementation writes each class's shared content into one JSON file. When concurrent writes conflict, the client merges keyed message records from both devices and retries; conflicting scalar edits use the latest server value. The API blocks a class data file from growing beyond 850 KB. Two-second polling uses more GitHub API requests, and actual delivery still depends on network, Vercel and GitHub response times. This is suitable for a small test/pilot, not a large or busy production deployment. A true WhatsApp-like service for many students needs a database and real-time messaging service. Do not advertise this GitHub version as suitable for thousands of simultaneous users.

## Deploy
1. Extract this ZIP and upload its contents to your main application repository.
2. Import/connect that main application repository in Vercel.
3. Add all **eight** environment variables above to the Vercel project.
4. Redeploy.
5. Open `/api/health`; it should return `ok: true` and an empty `missing` list.
6. Test two separate accounts on two devices/browsers: send chats, create announcements, update timetable and upload/download files. Confirm both devices see the updates before inviting students.


## Administrator account
The reserved username is `aypriestley`. Set a private `ADMIN_SETUP_KEY` in Vercel before creating it. During Leader Registration, enter `aypriestley`; the administrator setup-key field will appear. The key is required to create the only administrator account. The account receives all current leader permissions in its own class community and displays a diamond before its username. Usernames are unique regardless of capitalization. The first active leader for a school + department + level class community can register without approval. Later leader applications for that same community remain pending until an active leader in that exact community who has application-review permission approves or rejects them. A leader from another department or level cannot approve the application.


## Private chat presence

Private student-to-leader conversations display Online or Last seen, and show a typing indicator while the other person is composing. No read receipts are included. Presence is best-effort: the app refreshes a signed-in user's heartbeat once per minute, considers them online for up to 2.5 minutes after the last heartbeat, and checks the other participant's status about every six seconds. Presence and typing state use separate per-user JSON files in the private GitHub storage repository. GitHub is not a real-time presence service; these indicators can be delayed or unavailable and this implementation is for small-scale testing, not high-concurrency production.
