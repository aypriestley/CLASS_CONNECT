# CLASS CONNECT deployment

## GitHub repositories
Use two separate repositories:
- **Main application repository:** contains this ZIP's extracted project files and is connected to Vercel.
- **Private storage repository:** `class-connect-private-files`, used by server-side Vercel functions for accounts, shared class records and uploaded files.

The private storage repository must be private and have the configured branch (normally `main`). Create a fine-grained GitHub token restricted to that repository with Contents read/write permission.

## Vercel setup
1. Import the main application repository into Vercel.
2. Open Project Settings → Environment Variables.
3. Add `STORAGE_PROVIDER=github`, `GITHUB_OWNER`, `GITHUB_REPO=class-connect-private-files`, `GITHUB_BRANCH=main`, `GITHUB_TOKEN`, `AUTH_SECRET`, `FILE_URL_SECRET`, and `ADMIN_SETUP_KEY` (a private random key of at least 24 characters used once when creating the reserved `aypriestley` administrator account).
4. `AUTH_SECRET` and `FILE_URL_SECRET` must be different random values of at least 32 characters. Keep them server-side; do not add them to frontend files.
5. Redeploy after saving the variables.
6. Visit `https://YOUR-VERCEL-DOMAIN/api/health`.

## What syncs through GitHub
- Username/password account records and class membership. Usernames are unique without regard to uppercase/lowercase. The reserved `aypriestley` account is assigned administrator privileges only when its private setup key is supplied during Leader Registration.
- Shared class chat, group chat, direct-message records, announcements, assignments, questions/answers, timetable, resources, class information, group/community settings and notifications.
- PDF and voice-note file uploads.

The browser keeps only an offline cache. The app loads the class's shared record after sign-in, schedules message saves immediately, and checks for other-device updates about every two seconds while the page is visible. Newly received messages refresh the open chat automatically.

## Administrator setup
Before registering `aypriestley`, add `ADMIN_SETUP_KEY` to Vercel Environment Variables. Use a private random value of at least 24 characters. Open Leader Registration, enter the reserved username `aypriestley`, and the administrator setup-key field will appear. Enter the same key. Do not share it. The account is created once, receives every current leader permission in its assigned class, and has a diamond before its username. No other account can claim that username, including with different capitalization. The first leader for a school + department + level class community can register without approval. Additional leaders for that same class community must be approved by an active leader in that exact community; leaders from other departments or levels cannot approve them.

## Before launch
Test two different accounts on separate browsers/devices and verify that messages, announcements, assignments, timetable updates and files appear on both. Also test logout, persistent login, account deletion, and access restrictions.

**GitHub limitation:** each class's shared content is currently one JSON file, capped at 850 KB. Concurrent keyed message records are merged and retried after a SHA conflict; concurrent scalar edits keep the latest server value. Two-second polling increases GitHub API use, and delivery time still depends on network, Vercel and GitHub response times. GitHub is not a transactional or real-time database. This is a small pilot architecture, not a production WhatsApp-scale system. The administrator account receives all existing leader permissions within its own class community; this ZIP does not yet provide a global cross-school control centre.


## Private chat presence

Private student-to-leader conversations display Online or Last seen, and show a typing indicator while the other person is composing. Private messages also show a Seen receipt when the other participant opens the conversation. Presence is best-effort: the app refreshes a signed-in user's heartbeat once per minute, considers them online for up to 2.5 minutes after the last heartbeat, and checks the other participant's status about every six seconds. Presence and typing state use separate per-user JSON files in the private GitHub storage repository. GitHub is not a real-time presence service; these indicators can be delayed or unavailable and this implementation is for small-scale testing, not high-concurrency production.

## Automatic 60-day message retention

The project runs `/api/cleanup-messages` daily at 02:00 UTC (03:00 Nigeria time). It removes messages older than 60 days from general chat, student↔leader private messages, leaders lounge, and group chats. It also removes stored PDF/voice files and their metadata when they are no longer referenced by a retained message. Because the job runs daily, a message is removed on the first scheduled run after it passes 60 days (normally within 24 hours). Important: GitHub commit history can retain earlier versions of JSON files, so this is deletion from the current storage files, not a guarantee of permanent erasure from all Git history.

Before deploying, add `CRON_SECRET` in Vercel Project Settings → Environment Variables. Use a new random secret of at least 32 characters. Keep it private and do not commit it to GitHub. The Vercel Cron request is authorized with this secret. The scheduled cleanup runs on the production deployment; after deployment, check Vercel → Project → Cron Jobs/Logs for `/api/cleanup-messages`.
