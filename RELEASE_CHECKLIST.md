# CLASS CONNECT — go-live acceptance record

Do not invite real students until every required test below has an observed passing result. Fill in the date, build URL and tester beside each result. `Not tested` is not a pass.

## Deployment record

- Production URL: ______________________________
- Vercel deployment ID: _________________________
- Supabase project reference: ___________________
- App build / commit: ____________________________
- Test date: ____________________________________
- Tester(s): ____________________________________

## Supabase and authentication

- [ ] `supabase/schema.sql` runs fully on an empty test project without SQL errors.
- [ ] All intended tables, views, functions, triggers and grants exist.
- [ ] RLS is enabled on every exposed application table.
- [ ] Anonymous access is limited to the published directory and public runtime config.
- [ ] Student signup creates exactly one Auth user and profile.
- [ ] Leader signup creates the correct pending application or Founding Leader setup community.
- [ ] Email verification returns to the correct Vercel domain.
- [ ] Sign-in, session restore, sign-out and account switching work.
- [ ] Username and preferences update only the current profile.
- [ ] Password reset flow has been tested end to end.
- [ ] Account deletion/export and the retention policy are implemented and tested.

## Private GitHub file service

- [ ] `class-connect-private-files` is private and not the app source repository.
- [ ] Fine-grained GitHub token is limited to that repository and Contents read/write.
- [ ] GitHub and Supabase service secrets exist only in Vercel server environment variables.
- [ ] `/api/health` reports configured state after redeploy.
- [ ] PDF upload stores a file in the private repository and a row in `file_objects`.
- [ ] Voice-note upload stores a file in the private repository and a row in `file_objects`.
- [ ] An authorised community member can open the community file.
- [ ] A different-community student cannot request the file URL.
- [ ] An unrelated student cannot request a DM file URL.
- [ ] Oversized, malformed, unsupported-type and unauthenticated uploads are rejected.
- [ ] Expired or modified signed download links are rejected.
- [ ] Missing/revoked GitHub token and Supabase metadata errors fail closed.

## Feature database repository — still to implement

- [ ] Profiles and community membership load from Supabase on each device.
- [ ] General and leaders chat read/write through `messages`.
- [ ] Private messages enforce both sender and recipient/leader inbox permissions.
- [ ] Group chats read/write through `chat_groups` and `messages`.
- [ ] Ghost Mode feed masks real sender identity from ordinary members.
- [ ] Announcements, questions and assignments use `posts`.
- [ ] Answers and moderation use `answers`.
- [ ] Academic categories and resources use `resource_categories` and `resources`.
- [ ] Timetable and class information use their database tables.
- [ ] Notifications load and update through Supabase.
- [ ] Realtime events reconnect, deduplicate and respect permissions.
- [ ] Offline, retry, empty and permission-denied states are correct.

## Device and role tests

- [ ] Student A, Student B in another community, pending Leader C and active/founding Leader D are separate test identities.
- [ ] Direct REST/RPC attempts to bypass every protected action are rejected.
- [ ] The same account behaves correctly on two Android phones and one desktop browser.
- [ ] Install, update, logout, login, browser refresh and service-worker cache refresh work.
- [ ] Shared-device sign-out does not expose the previous user's cached records or files.
- [ ] Moderation, reports, backups and support escalation have an owner and documented process.

## Decision

- [ ] Technical reviewer approves.
- [ ] Privacy/security reviewer approves.
- [ ] No unresolved critical or high-severity issue remains.
- [ ] Controlled pilot approved.
- [ ] Public launch approved.

Approval owner and date: __________________________________________
