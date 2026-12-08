---
name: better-auth-protocols
description: Language-agnostic authentication wire protocol, SQL schema, rate-limit rules, OAuth callback flow, and fail-closed email delivery semantics under /api/auth/*. Use when implementing or integrating authentication backends and clients in any language.
---

# Auth Wire & Security Protocols (`/api/auth/*`)

Language-agnostic HTTP, JSON, cookie, database, and security specification for full-featured authentication (email OTP, email/password, password reset, Google OAuth, and session management). Implement this exact contract in Rust, TypeScript, Go, or Python so frontends and backends stay interchangeable.

## 1. Core Data Model

Five relational tables (use Unix epoch ms/s integers or ISO timestamps consistently):

- **`user`**: `id` (PK), `name` (never a hardcoded placeholder like `"Learner"` or `"User"` — derive from Google `profile` claims or email local-part trimmed/bounded to the DB byte limit), `email` (`UNIQUE`), `emailVerified` (bool/int), `image` (nullable), `onboardingComplete` (bool/int, default `0`), `termsAcceptedAt` (nullable), `termsVersion` (nullable), `privacyVersion` (nullable), optional `username` (`UNIQUE`, nullable), `createdAt`, `updatedAt`.
- **`session`**: `id` (PK), `expiresAt`, `token` (`UNIQUE`, stored as keyed SHA-256/HMAC digest — never plaintext), `ipAddress`, `userAgent`, `userId` (`FK -> user.id ON DELETE CASCADE`), `createdAt`, `updatedAt`. Index on `userId`.
- **`account`**: `id` (PK), `accountId`, `providerId` (e.g. `"credential"`, `"google"`), `userId` (`FK -> user.id ON DELETE CASCADE`), `accessToken`, `refreshToken`, `idToken`, `accessTokenExpiresAt`, `refreshTokenExpiresAt`, `scope`, `password` (Argon2id or Web Crypto PBKDF2 hash), `createdAt`, `updatedAt`. `UNIQUE(providerId, accountId)`.
- **`verification`**: `id` (PK), `identifier`, `value` (hashed OTP/token), `expiresAt`, `createdAt`, `updatedAt`. Index on `identifier`. (On Workers, a Durable Object is authoritative for atomic OTP consume/attempt tracking.)
- **`rateLimit`**: `id` (PK), `key` (`UNIQUE`), `count`, `lastRequest` (or Redis Lua / Durable Object sliding window).

### User-creation lifecycle hooks
- **Before create**: assign a deterministic/random default avatar if `image` is empty.
- **After create**: provision the user's personal workspace (`organization` with `personal = 1`, `membership` with `role = 'owner'`, and default settings):
  - **Monolith**: insert in the same DB transaction/batch.
  - **Microservices (DB-per-service)**: never write to another service's DB from `svc-auth`; emit an idempotent `user.created` event (Queue/NATS) or invoke `svc-workspace`'s idempotent `ensure_personal_workspace` RPC (plus lazy idempotent provisioning on first workspace read as fallback).

## 2. HTTP Endpoints (`/api/auth/*`)

All `POST` endpoints accept/return `application/json` and require `Origin` to match `trustedOrigins` (derived from `APP_URL`).

### Session, Onboarding & Profile
- `GET /api/auth/get-session` → `200` with `{ session, user }` (including `user.onboardingComplete`, `linkedAccounts`, or `null` when unauthenticated).
- `POST /api/auth/complete-onboarding` (`{ name, username?, acceptTerms: true, termsVersion?, privacyVersion? }`) → requires active session; validates input, persists `name`, optional `username`, `onboarding_complete = 1`, `terms_accepted_at`, `terms_version`, and `privacy_version`, and refreshes the session cache immediately.
- `POST /api/auth/sign-out` → revokes current session, emits `Set-Cookie` with `Max-Age=0`, returns `200`.
- `POST /api/auth/update-user` (`{ name?, image?, username? }`) → requires active session; updates allowed profile fields.
- `GET /api/auth/sessions` → lists active sessions for `session.userId` (id, userAgent, ipAddress, createdAt, expiresAt, isCurrent).
- `DELETE /api/auth/sessions/:id` → revokes one specific session owned by `session.userId`.
- `POST /api/auth/revoke-other-sessions` (`{}`) → revokes every session for `session.userId` except the current session.

### Email OTP (Passwordless 6-Digit Code)
- `POST /api/auth/email-otp/send-verification-otp` (`{ email, type?: "sign-in" | "sign-up" | "continue" }`)
  - Rate limit: **3 requests / 60s** per email/IP (`429`).
  - Generates 6-digit numeric code, stores **hashed** with **300s (5 min) TTL** and **5 allowed attempts**, bound to `(email, type)`.
  - Sends email via configured provider (`cloudflare_email_service` `[[send_email]]` or `resend`); returns `503` if delivery fails (never `200`).
- `POST /api/auth/sign-in/email-otp` (`{ email, otp, type?: "sign-in" | "sign-up" | "continue" }`)
  - Rate limit: **5 requests / 60s** (`429`).
  - Atomically compares hash and increments attempts on mismatch; consumes/deletes on match.
  - Honor `auth_flow_mode`:
    - `unified_auto_create` (default for passwordless B2C): creates a verified user (`emailVerified = true`, `onboardingComplete = false`, initial `name` derived from email local-part) on first login or signs into the existing account on return.
    - `separate_signin_signup` (opt-in B2B / invite-only): `sign-in` opens a session **only** for an existing user (never creates an account); `sign-up` creates a verified user only when the email does not already exist. Sets `HttpOnly` session cookie.

### Email & Password
- `POST /api/auth/sign-up/email` (`{ name, email, password, callbackURL }`)
  - Creates user (`emailVerified = false`) + `credential` account with hashed password; sends verification link to `callbackURL`.
- `POST /api/auth/sign-in/email` (`{ email, password }`)
  - Rejects unverified emails (`emailVerified == false`) and invalid credentials without revealing whether an address exists.
- `POST /api/auth/send-verification-email` (`{ email, callbackURL }`)
  - Anti-enumeration: always returns generic success for eligible/ineligible addresses (still returns `503` if mail transport is unconfigured).
- `POST /api/auth/request-password-reset` (`{ email, redirectTo }`)
  - Sends single-use reset token link; anti-enumeration response.
- `POST /api/auth/reset-password` (`{ token, newPassword }`)
  - Consumes reset token, updates password hash, and **revokes all existing sessions** for that user.

### Social OAuth (Google)
- `GET /api/config` → `{ google: boolean, authFlowMode: "unified_auto_create" | "separate_signin_signup" }` so the UI enables/disables Google and renders the matching flow cleanly.
- `POST /api/auth/sign-in/social` (`{ provider: "google", callbackURL, errorCallbackURL }`) → generates PKCE + signed `state` cookie, requests **`scope=openid email profile`**, returns `{ url }` for redirect.
- `GET /api/auth/callback/google` → validates `state`/PKCE, exchanges code for user info, and extracts `name` (and optional avatar URL) from Google claims—falling back to the email local-part if `name` is omitted (never a hardcoded placeholder).
  - **Account linking (`google_auto_link`)**:
    - When `google_auto_link` is **enabled** (default when Google login is on): if Google returns `email_verified === true` and an account with the same normalized email already exists, automatically link the `google` provider `account` row to that existing user and issue a session cookie (still reject unverified OAuth emails).
    - When `google_auto_link` is **disabled**: if the email already exists under another provider/method, redirect to `errorCallbackURL?error=account_not_linked` instead of merging identities.
  - On user cancel: redirect with `?error=access_denied`.
  - On success: under `unified_auto_create`, create (`onboardingComplete = false`) or find/link the Google `account`, issue session cookie, and redirect to validated `callbackURL` (or onboarding). Under `separate_signin_signup`, enforce the requested `signin` vs `signup` intent.

## 3. Auth Flow Modes, Org Membership & Ownership Invariants

### Auth flow mode (`auth_flow_mode`)
- **`unified_auto_create`** (default for passwordless B2C Email OTP + OAuth): single entry screen without Sign in / Sign up tabs. Both Email OTP and Google OAuth create a verified account on first login (entering Step 3 onboarding until `onboardingComplete === true`) or sign into the existing account on return (auto-linking Google to a matching verified email when `google_auto_link` is enabled, or rejecting with `account_not_linked` when disabled).
- **`separate_signin_signup`** (opt-in for B2B / invite-only): `sign-in` MUST NEVER silently create an account. Choose either anti-enumeration (generic `200` on unknown email) or explicit UX (`404 account_not_found` with a `"Create an account"` CTA preserving email and `?return_to=`) and document it in `AGENTS.md`.
- Password `sign-in` on an unverified user rejects login and surfaces an inline `"Resend verification link"` action (subject to cooldown).

### Multi-tenant org & last-owner invariants (enforce in `core`/`contracts` + DB)
1. **Last-owner invariant**: Every non-personal organization MUST always have `owner_count >= 1`.
   - **Leave org (`POST /api/orgs/:slug/leave`)**: `member`/`admin` may leave anytime; an `owner` may leave only if `owner_count > 1`. A sole `owner` gets **`409 last_owner`** and must either transfer ownership or delete the org.
   - **Demote / remove member**: `owner` cannot be demoted or removed when `owner_count == 1` (`409 last_owner`).
   - **Role hierarchy**: `admin` can manage `member`s and workspace resources, but **cannot** promote to `owner`, demote/remove an `owner`, transfer ownership, or delete the org.
2. **Account deletion (`DELETE /api/account`)**:
   - **Blocked (`409 owns_shared_orgs`)** if the user is the sole `owner` of any shared org; return `blockingOrgs: [{ slug, name, memberCount }]` so the UI links directly to transfer/delete for each.
   - Cascade-delete the user's personal workspace, sessions, and accounts atomically once unblocked.
3. **Invitations**:
   - Single-use hashed token with TTL (e.g. 7 days), bound to `(orgId, invitedEmail, role)`.
   - Accepting requires the signed-in user's verified email to match `invitedEmail`; on mismatch return `403 email_mismatch` so the UI offers `"Sign out and sign in as <invitedEmail>"`.
4. **Re-authentication for catastrophic actions**:
   - Transferring ownership or deleting an org/account requires a **fresh session** (e.g. authenticated within 15 min) or an explicit step-up verification (password or fresh email OTP).

## 4. Non-Negotiable Security & Operational Rules

1. **Signing secret**: require `>= 32` chars; fail fast on startup if missing/short.
2. **Cookies**: `HttpOnly; SameSite=Lax; Path=/`; set `Secure` whenever `APP_URL` starts with `https:`.
3. **Fail-closed email delivery**: support the configured `email_provider` (`cloudflare_email_service` via `[[send_email]] name = "EMAIL"` passing `to: ["user@example.com"]` as a string array, with optional Resend fallback; or `resend` via `RESEND_API_KEY`). Before processing email-sending auth endpoints, if no configured email transport (or local dev sink) is available or the provider rejects delivery, respond **`503`** with an actionable message — never claim an email was sent. Pass `Idempotency-Key` when retrying HTTP provider calls.
4. **Global + per-route rate limiting**: default `90 req / 60s`, tighter rules on OTP send (`3 / 60s`) and OTP verify (`5 / 60s`), returning `429` with `Retry-After`.
5. **Safe redirects**: validate `?next=` / `?return_to=` against a strict relative-path allowlist; reject protocol-relative (`//evil.com`) or external URLs.
6. **Client UX contract**: 30s resend cooldown keyed by normalized email, 6 individual single-digit numeric OTP slots (`autoComplete="one-time-code"`), and auto-redirect away from `/login` when `GET /api/auth/get-session` returns a verified onboarded user.
