# VIP, accounts and manager access update

- Removed the "two usernames for Student + Leader" note. New rule shown instead: each person can only have one account (server blocks registering while signed in).
- Usernames are unique only inside one school + department + level. Same username is fine in another school/course. Login matches by password across same-named accounts. Run `supabase-username-per-community.sql` once in Supabase.
- VIP: the word "VIP" is written under the username. The diamond is for leaders only.
- Glass interface is VIP-only (solid surfaces for everyone else). The platform-wide VIP trial was turned off because it gave glass to everyone.
- VIP explanations/examples moved from the landing page and top of the VIP page to the payment area. Yearly plan shows "Save 16.7%".
- aypriestley: lifetime VIP; "Give VIP" per account (lifetime or N days); "Open community" / "Switch community" to enter any community, see all chats/groups/private messages, and delete any message.
- Sign-up now offers two choices: "Register as a leader" and "Join a community" (communities that leaders already created). The separate "Student" registration wording is removed.
- Invite links/codes: leaders tap "Share invite" on their dashboard; /#/join/CODE opens the join page with school, department and level already chosen.
- Email at sign-up (unique, so one person = one account) plus a one-time recovery code; "Forgot your password?" resets with email + code. Existing accounts add this under Account > Account recovery.
- Manager audit log (run supabase-vip-update-v4.sql): logs opening communities, deleting messages/accounts/communities/courses, granting VIP. Console has account search and "Look-alike" flags to spot impersonators; delete them from the row.
- VIP expiry reminder banner (7 days before, and after it ends).
- Files the manager uploads while inside another community now belong to that community.
