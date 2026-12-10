# Pre-launch checklist
- [ ] Configure private GitHub storage and all Vercel secrets.
- [ ] Verify `/api/health`.
- [ ] Test username registration, duplicate username rejection, login, session restoration, logout and self-deletion.
- [ ] Test private PDF/voice upload and download.
- [ ] Verify no secret appears in browser source or Git history.
- [ ] Verify cross-device chat and shared class records using two separate student accounts before launch.
- [ ] Replace GitHub JSON storage with a transactional database and real-time messaging service before scaling beyond a small pilot.


Private-message read receipts: outgoing messages display “Seen” after the other participant opens the conversation. This applies only to private student–leader messages; there is no read receipt in general class chat or the leaders lounge. The receipt uses the shared dmRead timestamp stored with the class data in GitHub.
