# Folio Firestore Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}/...` belongs strictly to `userId` (`request.auth.uid == userId`) and requires a verified authenticated user (`request.auth.token.email_verified == true`).
2. PII (`phoneNumber`, `phoneChannel`) is isolated in `/users/{userId}/private/preferences` and never readable by any other user.
3. Every `ownerId` field must match `request.auth.uid` on create and remain immutable on update.
4. Every `createdAt` timestamp must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on create and update.
5. Attachments under `/users/{userId}/notes/{noteId}/attachments/{attachmentId}` verify parent note existence and ownership via `get()` on create/update/delete.
6. All string lengths, array sizes (`tags <= 10`, `checklist <= 60`, `roadmap <= 20`), and document IDs (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars) are bounded.
7. Terminal lock: once a reminder reaches `status == 'completed'`, updates are restricted or disallowed except reopening explicitly? Actually, following strict terminal state locking: completed reminders cannot be silently mutated; users may delete or create a fresh reminder if needed.
8. Default-deny catch-all at `/databases/{database}/documents/{document=**}`.

## 2. Dirty Dozen Adversarial Payloads (all must return PERMISSION_DENIED)
1. **Cross-user Note Read**: User B reads `/users/userA/notes/note1`.
2. **Cross-user PII Read**: User B reads `/users/userA/private/preferences`.
3. **Owner Spoofing on Create**: User A writes a note with `ownerId: 'userB'`.
4. **Shadow Ghost Field Injection**: User A creates a folder with extra key `isAdmin: true`.
5. **Unverified Email Write**: Authenticated user with `email_verified: false` creates a note.
6. **ID Poisoning**: User A creates a note with document ID containing invalid characters or length > 128.
7. **Timestamp Forgery**: User A creates a note with backdated client `createdAt`.
8. **Immutable Field Mutation**: User A updates a note changing `ownerId` or `createdAt`.
9. **Array Bomb**: User A saves a note with 15 tags (exceeds max 10) or non-string first tag.
10. **Orphan Attachment Create**: User A creates an attachment under a nonexistent `noteId`.
11. **Value Poisoning on Update**: User A updates a theme setting `textureOpacity: 99` (outside 0..1).
12. **Terminal State Mutation**: User A updates a reminder whose `status` is already `'completed'`.
