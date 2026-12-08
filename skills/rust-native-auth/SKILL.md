---
name: rust-native-auth
description: Modular Rust-native authentication with AuthStore/TokenStore traits, MemoryStore tests, typed AuthSession extractors, and secure sessions. Use when implementing or modifying auth in Rust backends.
---

# Rust-Native Modular Authentication

Self-contained authentication architecture built on small traits, in-memory testability, typed session extractors, and zero framework lock-in.

## Architecture

- Mount auth endpoints under `/api/auth/*` matching the exact wire protocol in `better-auth-protocols` (`get-session`, `complete-onboarding`, `sign-out`, `update-user`, `sessions` `GET`/`DELETE`, `revoke-other-sessions`, `email-otp/send-verification-otp`, `sign-in/email-otp`, plus password/OAuth endpoints only when selected).
- Define small traits in `crates/app` (or `crates/svc-auth/src/application`):
  - `AuthStore`: users (including `onboarding_complete`, `terms_accepted_at`, `terms_version`, `privacy_version`), sessions, linked OAuth accounts.
  - `TokenStore` / `AtomicGuard`: single-use verification codes/tokens, attempt limits, resend cooldown, rate limits.
  - `EmailSender`: Cloudflare Email Service (`[[send_email]] name = "EMAIL"`, passing `to: ["user@example.com"]` as a string array) with optional Resend fallback on Cloudflare Workers, or Resend on VPS/local; for local dev without a live provider, use a dev-only capture sink (or fail-closed `503 email_unavailable`).
- Wire **both** `MemoryStore` (for fast native `cargo test`) **and** production DB/KV/DO/Redis adapters through the **same** generic `AuthService<S, T, E>` in `application` — never duplicate auth/business logic directly in HTTP route handlers.
- Enforce authentication on protected routes with a **typed `AuthSession` extractor/guard** so handlers cannot accidentally skip auth checks.

## Security & UX invariants

- **Hashed secrets only**: Never store raw session tokens or verification codes; store keyed SHA-256 / HMAC-SHA256 digests only. Never log codes, tokens, or secrets.
- **Passwords** (when enabled): Argon2id on VPS/local; Web Crypto PBKDF2 on Workers.
- **Email codes / magic links**: Short-lived (e.g. 5–10 min), single-use, attempt-limited (e.g. 5 tries), resend cooldown (30s), rate-limited on both request and verify.
  - Honor `auth_flow_mode`: under `unified_auto_create` (default for passwordless B2C), first-time OTP or Google OAuth creates a verified account (`onboarding_complete = 0`) and returning login signs in; under `separate_signin_signup`, enforce strict `signin` vs `signup` intent. Always derive initial display names from Google `profile` claims or the email local-part (never hardcoded `"Learner"`/`"User"`).
  - Never report success when email delivery fails; return an actionable `503 email_unavailable` when the configured email transport is unconfigured or rejects delivery.
- **Cookies & CSRF**: `HttpOnly`, `SameSite=Lax`, `Secure` (in HTTPS environments), `Path=/`. Enforce `Origin` validation against configured trusted origins on state-changing requests.
- **OAuth** (when enabled): request `scope=openid email profile`, extract `name` (and optional avatar URL) with email local-part fallback, validate PKCE + `state`, honor `google_auto_link` (auto-link to an existing user with the same verified email when `email_verified === true`, or reject with `account_not_linked` when disabled), and expose graceful unavailable state when credentials are missing.
- **Redirect preservation**: Validate and preserve `?return_to=` (relative paths only, never open redirects).
