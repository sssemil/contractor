---
name: rust-native-auth
description: Modular Rust-native authentication with AuthStore/TokenStore traits, MemoryStore tests, typed AuthSession extractors, and secure sessions. Use when implementing or modifying auth in Rust backends.
---

# Rust-Native Modular Authentication

Self-contained authentication architecture built on small traits, in-memory testability, typed session extractors, and zero framework lock-in.

## Architecture

- Mount auth endpoints under `/api/auth/*` matching the exact wire protocol in `better-auth-protocols` (`get-session`, `sign-out`, `update-user`, `revoke-other-sessions`, `email-otp/send-verification-otp`, `sign-in/email-otp`, plus password/OAuth endpoints only when selected).
- Define small traits in `crates/app` (or `crates/svc-auth/src/application`):
  - `AuthStore`: users, sessions, linked OAuth accounts.
  - `TokenStore` / `AtomicGuard`: single-use verification codes/tokens, attempt limits, resend cooldown, rate limits.
  - `EmailSender`: Resend adapter for production; for local dev without `RESEND_API_KEY`, use an ignored local file outbox on VPS/local, or a dev-only KV/DO outbox sink (or fail-closed `503 email_unavailable`) on Cloudflare Workers.
- Wire **both** `MemoryStore` (for fast native `cargo test`) **and** production DB/KV/DO/Redis adapters through the **same** generic `AuthService<S, T, E>` in `application` — never duplicate auth/business logic directly in HTTP route handlers.
- Enforce authentication on protected routes with a **typed `AuthSession` extractor/guard** so handlers cannot accidentally skip auth checks.

## Security & UX invariants

- **Hashed secrets only**: Never store raw session tokens or verification codes; store keyed SHA-256 / HMAC-SHA256 digests only. Never log codes, tokens, or secrets.
- **Passwords** (when enabled): Argon2id on VPS/local; Web Crypto PBKDF2 on Workers.
- **Email codes / magic links**: Short-lived (e.g. 10 min), single-use, attempt-limited (e.g. 5 tries), resend cooldown (e.g. 60s), rate-limited on both request and verify.
  - Separate `signin` and `signup` intent: never silently create an account during `signin`.
  - Never report success when email delivery fails; return an actionable `503 email_unavailable` when Resend is unconfigured or rejects delivery.
- **Cookies & CSRF**: `HttpOnly`, `SameSite=Lax`, `Secure` (in HTTPS environments), `Path=/`. Enforce `Origin` validation against configured trusted origins on state-changing requests.
- **OAuth** (when enabled): PKCE + `state` validation, explicit account-linking rules, and graceful unavailable state when credentials are missing.
- **Redirect preservation**: Validate and preserve `?return_to=` (relative paths only, never open redirects).
