# Security Summary

**Anbe — SIVAM** has been upgraded with end-to-end client-side zero-knowledge encryption, strict backend API & WebSocket security hardening, least-privilege Firestore security rules, and an automated security verification suite.

### 1. Client-Side Zero-Knowledge Encryption (`AES-GCM`, 256-bit)
- **Web Crypto Vault (`/src/services/cryptoVault.ts`):** Derives non-extractable (`extractable: false`) 256-bit `AES-GCM` keys using `PBKDF2` (`SHA-256`, `210,000` iterations, per-user random 16-byte salt). Every encrypted write generates a fresh random 12-byte IV (`enc:v1:<iv_b64>:<ct_b64>`).
- **Protected Storage & Cloud Sync (`/src/services/localWorkspace.ts`, `/src/services/sivamFirestore.ts`):** Sensitive user content—Private Quick Notes (`journalEntries`), Story chapters, Win Wall entries (`wins`), What SIVAM Remembers (`memories`), living persona (`userPersona`), `pillars`, `quests`, mood notes, and chat history—is encrypted in the browser before persisting to `localStorage` or Firestore.
- **Passphrase & Recovery Controls (`/src/pages/SivamSettingsPage.tsx`):** Users can set/rotate a custom Privacy Passphrase, lock/unlock the in-memory vault during active sessions, and export a decrypted JSON or Markdown backup when unlocked.

### 2. Backend & WebSocket Security Hardening (`/server.ts`)
- **Strict Secret Isolation & Log Scrubbing:** `GEMINI_API_KEY` and `FIREBASE_SERVICE_ACCOUNT_JSON` are read exclusively server-side from `process.env` and redacted via `redactSensitiveLog` / `redactOutputSecrets`.
- **HTTP Security Headers (`helmet`):** Enforces `Content-Security-Policy` (allowing Rive WASM `'wasm-unsafe-eval'`, Google Fonts, Firebase Auth/Firestore, and Render endpoints), `Strict-Transport-Security` (`max-age=31536000; includeSubDomains; preload`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: strict-origin-when-cross-origin`.
- **Strict CORS & Origin Checks:** Allows only `https://anbe-sivam.onrender.com`, `http://localhost:5173`, `http://localhost:3000`, `APP_URL`, and `ALLOWED_ORIGINS`; blocks disallowed `Origin` headers with HTTP `403` on HTTP routes and WebSocket `/ws/live` upgrades.
- **Firebase ID Token Authentication & Rate Limiting:** Requires a verified Firebase Auth `Bearer <idToken>` (verified server-side via `firebase-admin`) across `/api/anbu`, `/api/sivam/*`, `/api/herba/*`, and `/ws/live`, with per-IP (`180/min`) and per-UID (`60/min`) rate limiting via `express-rate-limit`.
- **Payload Validation & Guardrails:** Enforces a `4MB` JSON cap (returning HTTP `413`), strict `tone`/`language`/`speedTier` enums, multimodal MIME/size limits, and server-side prompt-injection & Kid-Mode safety boundaries.

### 3. Firebase Firestore Security Rules (`/firestore.rules`)
- Default-deny root (`allow read, write: if false;`), verified user enforcement (`isVerifiedUser()`), and owner isolation (`request.auth.uid == userId` & `ownerId == request.auth.uid`) across all collections (`users`, `pillars`, `quests`, `journalEntries`, `wins`, `memories`, `messages`, `userPersona`, `moodCheckIns`, `practiceSessions`, `activationCodes`, `registeredEmails`, `appConfig`).
- Removed built-in hardcoded activation privilege codes (`UG3010`, `ANBU55`); restricted admin elevation strictly to verified bootstrap administrator or single-use atomic `/activationCodes/{codeId}` documents (`maxUses == 1 && usedCount == 0`).

### Residual Notes
- **Firestore Rules Deployment:** Updated `firestore.rules` must be published to Firebase project `anbesivam-9fc48` (`ai-studio-anbesivam-22fda578-7a5f-4554-af6c-a878f75bc3dd`) via the Firebase Console or `firebase deploy --only firestore:rules`.
- **Transitive Lockfile Advisories:** Earlier audit noted pre-existing upstream transitive advisories (`@grpc/grpc-js`, `glob`, `minimatch`) in the existing lockfile; no vulnerabilities were introduced by the added security packages (`helmet`, `cors`, `express-rate-limit`, `firebase-admin`).

## PoC Verification
- **`npm run build`**: Built Vite production bundle (`dist/`) in `2.06s` with `vite-plugin-pwa` SW precaching (`57` entries).
- **`npx eslint firestore.rules`**: Passed with exit code `0` (`0` errors, `0` warnings).
- **`node tests/security.test.js` & `npm run test:security`**: Executed `11` tests across `4` suites (`11` passed, `0` failed):
  1. AES-256-GCM encryption round-trip, non-extractable `PBKDF2` key derivation, unique IV per write, wrong-passphrase rejection, and `SivamVaultSessionManager` lock/unlock.
  2. Firestore rules verification confirming root default-deny, removal of `UG3010`/`ANBU55`, and `PERMISSION_DENIED` on cross-user IDOR attempts on `/users/{userB}/journalEntries` and `/users/{userB}/quests`.
  3. Live Express server test on `/api/anbu` & `/ws/live` verifying Helmet security headers, `401` on missing/expired/tampered Bearer tokens, `403` on disallowed `Origin`, `413` on `>4MB` payloads, `400` on invalid enums, and WebSocket unauthenticated rejection (`1008`).
  4. Prompt-injection instruction leak and Kid-Mode bypass attempts returning safe guarded responses without key/prompt disclosure.
  5. Recursive `dist/` bundle scan confirming zero `AIza`, `GEMINI_API_KEY`, `FIREBASE_SERVICE_ACCOUNT_JSON`, PEM keys, or removed invite codes.
