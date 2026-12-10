# Backend status

Implemented in this revision:
- Supabase removed from runtime and deployment files.
- Username + password registration and login, with scrypt password hashes and random salts.
- HTTP-only signed login cookie with automatic session restoration.
- Self-service account deletion while signed in.
- Private GitHub account records through Vercel server functions.
- Shared class records saved in GitHub per community, including chats, groups/direct-message records, announcements, assignments, questions/answers, timetable, resources, class information, reports, community settings and per-user notifications.
- Browser loads shared class data after login, autosaves changes, and polls for other-device updates approximately every six seconds.
- Private GitHub PDF and voice-note upload/download routes.

Known limitations:
- Each class's shared content is currently one JSON file capped at 850 KB. Simultaneous writes can conflict; the app detects a conflict and reloads the latest saved data, so the last unsaved change may need to be entered again.
- GitHub is not a transactional or real-time database. This is a small pilot implementation, not a production-ready WhatsApp-scale backend.
- Password reset is unavailable without email. A user who is logged out and has forgotten the password cannot prove account ownership to delete it.
- Live GitHub/Vercel testing with two separate accounts/devices is still required before launch.


## Leader registration approval
The first active leader for a school + department + level community can register without approval. Further leader applications for that exact community are pending. Approval/rejection is handled by the server against the private GitHub account records and is allowed only to an active leader of the same community who has application-review permission (including its founding leader). Pending applicants do not receive leader access.


## Private chat presence

Private student-to-leader conversations display Online or Last seen, and show a typing indicator while the other person is composing. No read receipts are included. Presence is best-effort: the app refreshes a signed-in user's heartbeat once per minute, considers them online for up to 2.5 minutes after the last heartbeat, and checks the other participant's status about every six seconds. Presence and typing state use separate per-user JSON files in the private GitHub storage repository. GitHub is not a real-time presence service; these indicators can be delayed or unavailable and this implementation is for small-scale testing, not high-concurrency production.
