# CLASS CONNECT — pitch and prelaunch checklist

## What can be demonstrated

- Responsive landing page and installable PWA shell.
- Supabase email/password registration and sign-in after real project configuration.
- Student and leader profile setup flows after applying the schema.
- Community setup screens, student/leader navigation and local UI flows for chat, resources, announcements, assignments, questions and answers.
- Private GitHub PDF/voice-note service after GitHub + Vercel secrets are configured and the file metadata schema is applied.
- Theme toggle and isolated example sandbox.

## Exact limitation to disclose

The app's full class content is not yet synchronized between devices. Current messages, posts, resources, assignments, answers, timetable, groups and notifications still use a local in-browser model/cache. Supabase Auth and the private file service do not make those features cross-device automatically. Do not claim live multi-user chat, shared class records, production readiness or real usage numbers.

## Pitch walkthrough

1. **Problem:** “Class communication is scattered across chats, documents and separate class groups. CLASS CONNECT gives each class a structured home for communication and academic coordination.”
2. **Student example:** Open **Explore an example → View as a student**. Show the home screen, academic section, sample resources, assignments/questions, announcements and private contact flow.
3. **Leader example:** Exit the example and open **Explore an example → View as a Founding Leader**. Show the setup experience, team/permissions, member management and moderation screens.
4. **Product direction:** Explain that Supabase authentication and private file storage are the current integration milestone, with shared class records and Realtime as the next release gate.

Use the built-in synthetic example only. Do not enter real student names, contact details, private messages, academic records or actual class files in a pitch demonstration.

## Role-isolation test matrix — required after SQL deployment

Use separate test users: student A, student B in a different community, pending leader C and active/founding leader D.

| Attempt | Expected |
|---|---|
| Student reads their own profile | Allowed |
| Student reads another community's profile | Denied |
| Student edits role, status, founding, permissions or community ID | Denied |
| Pending leader invokes leader-only operations | Denied |
| Student publishes an announcement/assignment | Denied |
| Student approves an answer or pins a message | Denied |
| Student reads their own community's general messages | Allowed |
| Student reads leaders-only messages | Denied |
| Student reads another student's private messages/files | Denied |
| Student forges another sender ID | Denied |
| Student reads Ghost Mode raw sender identity | Denied |
| Authorised leader reviews a pending leader application | Allowed |
| Leader promotes themselves or edits protected profile fields | Denied |
| User from another community reads private community content | Denied |
| Unrelated student requests a DM file URL | Denied |
| Active authorised member requests a community file URL | Allowed |

Record actual outcomes in `RELEASE_CHECKLIST.md` before using real records. UI tests alone are insufficient; call Supabase REST/RPC endpoints directly too.
