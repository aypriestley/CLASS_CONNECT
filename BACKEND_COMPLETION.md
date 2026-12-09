# CLASS CONNECT — remaining backend work

## Implemented in this prelaunch build

- Supabase JS client uses the browser-safe publishable/anon key; service credentials are not shipped to the browser.
- Email/password sign-up, verified-email flow, sign-in, session restoration and sign-out.
- A profile-provisioning RPC creates the matching `profiles` row for a Supabase Auth user and handles student join / leader application / new Founding Leader community creation.
- Profile hydration and the public school/department/community directory are loaded from Supabase.
- Username and notification preference updates use the signed-in Supabase session.
- Vercel file endpoints verify the Supabase access token, check active profile/community/channel membership, upload to a separate private GitHub repository and save a file metadata row in Supabase.
- File downloads are authorised against `file_objects` RLS before a short-lived same-origin signed URL is issued. GitHub credentials remain server-only.
- A per-account local cache preserves the existing nested class-content UI on the same device only. It does not sync across devices and is not a server database.

## Still required before a real student launch

### 1. Build the Supabase content repository

Implement explicit repositories and screen loading/saving for every feature. The app's `S.data` nested state is a UI model, not a reliable server record. Do not upload it as one JSON snapshot or rely on the local cache as a database.

| Existing app concept | Supabase table(s) |
|---|---|
| School / department / community | `schools`, `departments`, `communities` |
| Profiles / roles / preferences | `profiles` |
| General, leader, direct and group messages | `messages`, `chat_groups`, `messages_feed` |
| Announcements, questions, assignments | `posts` |
| Student answers and moderation | `answers` |
| Academic categories and PDFs | `resource_categories`, `resources`, `file_objects` |
| Timetable | `timetable_entries` |
| Class information | `community_info` |
| Notifications | `notifications` |
| Message reports | `message_reports` |

Every create/update/delete must be a row-level database operation using the signed-in session. Map the UI fields to the SQL columns; enforce authorship, community IDs, leader permissions and Ghost Mode on the database side. Add pagination and query limits for messages and long lists.

### 2. Add Realtime

Subscribe only to records the current member is allowed to see. Reconnect after network loss; deduplicate events; handle out-of-order delivery; remove subscriptions on sign-out/community switch. Realtime must not expose raw Ghost Mode sender IDs or unrelated private conversations.

### 3. Complete identity and account lifecycle

Add a password-reset screen and verify its redirect flow. Add a supported account-deletion request or self-service deletion flow that also handles Auth and related records under a clear retention policy. Add privacy notice, terms, support contact and account-data export rules. Do not claim account deletion is implemented while the account screen still displays the administrator-contact notice.

### 4. Validate SQL and backend permissions

The current schema has not been run against a live PostgreSQL/Supabase project by this build. Apply it to a new empty test project, resolve every SQL error, and test the policies using separate Auth users. Directly call REST/RPC endpoints to test forbidden operations; UI hiding alone is not security.

### 5. Test the entire file lifecycle

Test upload, metadata insertion, authorised retrieval, denied retrieval, expired signatures, invalid MIME, oversized request, malformed base64, missing GitHub path, revoked GitHub token and failed Supabase metadata write. Confirm the private repository remains private. Add an administrator process for orphaned GitHub objects and deleted file metadata.

### 6. Operations and reliability

The in-memory rate limiter is best-effort per serverless instance, not a shared abuse-control service. Add a shared rate limit or Vercel Firewall rules. Monitor GitHub API quota, repository growth, Vercel Function usage and Supabase usage. Set backups, retention windows, incident contacts and token-rotation reminders. Test service-worker updates and offline states on Android devices.

## Do not skip

The prelaunch build is suitable for a technical walkthrough and controlled integration test. It is **not production-ready for student data** until the content repository, Realtime, live SQL/RLS checks and multi-device acceptance tests are complete.
