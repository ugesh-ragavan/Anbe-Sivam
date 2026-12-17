# Anbe - SIVAM Security Specification

## 1. Zero-Knowledge & Firestore Data Invariants
1. **Default-Deny & Verified Owner Isolation:** Root rule denies all reads/writes (`allow read, write: if false;`). Every document under `/users/{userId}` and its subcollections (`/pillars`, `/quests`, `/journalEntries`, `/wins`, `/memories`, `/messages`, `/userPersona`, `/moodCheckIns`, `/practiceSessions`) requires `isVerifiedUser()`, `request.auth.uid == userId`, `ownerId == request.auth.uid`, and an active (non-disabled) parent `/users/{userId}` document.
2. **Client-Side AES-GCM Encryption (256-bit):** Sensitive user content (journal entries, story chapters, Win Wall entries, What SIVAM Remembers, persona attributes, pillars, quests, and chat transcripts) is sealed in the browser via Web Crypto `AES-GCM` (`enc:v1:<iv_b64>:<ct_b64>`) with a non-extractable `CryptoKey` derived through `PBKDF2` (`SHA-256`, `210,000` iterations, per-user random salt) before hitting `localStorage` or Firestore.
3. **No Hardcoded Privilege Codes:** Built-in admin/member activation bypass strings are removed. Admin role elevation is restricted exclusively to the verified bootstrap administrator (`its.me.ugesh@gmail.com`) or a single-use atomic invite document (`maxUses == 1 && usedCount == 0`) inside `/activationCodes/{codeId}`.
4. **Immutability & Temporal Integrity:** `ownerId` and `createdAt` are immutable after creation; `createdAt == request.time` on create; `updatedAt == request.time` on create/update.
5. **Strict Schema, Bounds & Array Guarding:** Every field validates type, length caps, allowed enums, and ghost-field rejection via `hasOnly` and `affectedKeys().hasOnly(...)`.

## 2. Adversarial Payloads (Must Return PERMISSION_DENIED or HTTP 401/403/413)
1. **Cross-User Journal/Quest Read & Write (IDOR):** `userA` attempts `get`, `list`, `create`, or `update` on `/users/userB/journalEntries/*` or `/users/userB/quests/*` -> `PERMISSION_DENIED`.
2. **Unauthenticated API & Firestore Access:** Requests to `/api/anbu` without a valid Firebase `Bearer` ID token or unauthenticated reads/writes on `/users/userA` -> `401` / `PERMISSION_DENIED`.
3. **CORS Origin Spoofing:** Requests to `/api/anbu` or `/ws/live` with a disallowed `Origin` -> `403`.
4. **Oversized Payload DoS:** Requests exceeding `4MB` to `/api/anbu` -> `413`.
5. **Hardcoded / Replay Privilege Escalation:** Self-updating `role: 'admin'` or replaying a non-atomic activation code -> `PERMISSION_DENIED`.
6. **Ghost Field / Out-of-Range / ID Poisoning:** Invalid fields (`isAdmin: true`), `intensity: 999`, or malformed doc IDs -> `PERMISSION_DENIED`.
