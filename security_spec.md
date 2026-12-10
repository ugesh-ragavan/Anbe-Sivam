# Anbe - SIVAM Security Specification (Phase 0 — Payload-First TDD)

## 1. Data Invariants
1. **Strict Private-by-Default Owner Isolation:** Every document under `/users/{userId}` and its subcollections (`/memories`, `/moodCheckIns`, `/journalEntries`, `/practiceSessions`, `/messages`) is readable and writable ONLY by the authenticated verified owner (`request.auth.uid == userId`). No user can read, list, modify, or delete another user's private reflections, mood logs, memories, or chat history.
2. **Master Gate Relational Sync:** No subcollection document may be created, read, updated, or deleted unless the parent `/users/{userId}` document exists.
3. **Immutability & Temporal Integrity:** `ownerId` and `createdAt` are immutable after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create/update.
4. **Strict Schema, Bounds & Array Guarding:** Every string has an explicit `.size()` bound, every array has a `.size()` limit and element-type check, every document ID matches `^[a-zA-Z0-9_\-]+$` (`1..128` chars), and shadow/ghost fields are rejected via `hasOnly`.
5. **Secure List Queries:** Every `allow list` rule explicitly enforces `resource.data.ownerId == request.auth.uid` rather than delegating filtering to the client.
6. **Full User Data Control:** Users can edit/delete individual memories, journals, mood check-ins, practice sessions, and chat messages, and can wipe their own data completely via Delete All Data.

## 2. Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-User Journal Read:** User B attempts `get` on `/users/userA/journalEntries/entry-1`.
2. **Cross-User Mood List Scrape:** User B attempts `list` on `/users/userA/moodCheckIns`.
3. **Unauthenticated Access:** Anonymous/unauthenticated client attempts `get` or `write` on `/users/userA`.
4. **Identity Spoofing:** User A creates `/users/userA/memories/mem-1` with `ownerId: "userB"`.
5. **Ghost Field Injection:** User A updates `/users/userA` with `{ isTherapist: true }` or `{ role: "admin" }`.
6. **ID Poisoning:** User A writes `/users/userA/journalEntries/bad$id..with spaces`.
7. **Client Timestamp Forgery:** User A creates `/users/userA/moodCheckIns/m-1` with a forged past timestamp.
8. **Immortal Field Tampering:** User A updates `/users/userA/memories/mem-1` modifying `createdAt` or `ownerId`.
9. **Intensity Out-of-Range Poisoning:** User A logs a mood check-in with `intensity: 999` or `intensity: "high"`.
10. **Array Exhaustion:** User A writes 20 tags to a mood check-in (cap is 4) or 20 follow-up questions to a journal (cap is 5).
11. **Oversized Content Injection:** User A writes a 50KB memory note (cap is 280 chars).
12. **Orphaned Subcollection Write:** User A writes `/users/userA/journalEntries/j-1` before `/users/userA` exists.
