---
name: rust-clean-api
description: Clean-architecture Rust VPS backend with Axum, Tokio, SQLx Postgres, Redis, and Docker Compose. Use when building or modifying Rust HTTP APIs, Postgres migrations, Redis scripts, or VPS container deployments.
---

# Rust Clean API (Axum + Postgres + Redis + Docker)

## Layering

- `crates/app`: runtime-agnostic use cases, repository/store traits (`AuthStore`, `TokenStore`, `AtomicGuard`, domain stores), and an in-memory `MemoryStore` so `cargo test -p app-core -p app` runs natively in milliseconds with zero external services.
- `crates/api`: thin Axum + Tokio + SQLx adapter organized into `src/{domain,application,adapters,infra}` with `lib.rs` and `main.rs`.
  - `domain`: HTTP/app error mapping (never leak raw SQL/Redis/provider error strings to clients).
  - `application`: service facade wiring `crates/app` to concrete adapters.
  - `adapters`: HTTP routes, typed extractors (`AuthSession`), Postgres repositories, Redis store, email sender.
  - `infra`: config loading, pools, telemetry, graceful shutdown.

## Postgres & SQLx

- Store ordered, idempotent SQL migrations in `crates/api/migrations` (or `crates/svc-*/migrations`).
- Mirror `app-core` / `contracts` invariants with database `UNIQUE` and `CHECK` constraints (role enums, byte/char lengths, non-empty trimmed strings, state transitions).
- Read `DATABASE_URL` from ignored `.env` or mounted secret files (`*_FILE` support where appropriate).
- Keep builds working offline (`SQLX_OFFLINE=true`); commit `.sqlx/` refreshed via `cargo sqlx prepare` whenever using compile-time `query!` macros.

## Redis

- Use `redis::aio::ConnectionManager` configured via `REDIS_URL`.
- Use `GETDEL` for single-use bearer/magic-link tokens.
- Use atomic Lua scripts for versioned cache, compare-and-delete email-code verification (so a mistyped code increments attempts without burning a valid code), and sliding/fixed-window rate limits.
- Set explicit TTLs and cache-miss fallbacks; never treat Redis as durable product state.

## Containers & VPS deployment

- Multi-stage Rust builder Dockerfile (`SQLX_OFFLINE=true`) copying the release binary and `migrations/` into a minimal non-root runtime image with `/healthz` and `/readyz` health checks.
- Docker Compose includes the app, UI, reverse proxy (Caddy/Nginx with HTTPS), and only selected backing services (Postgres, Redis, NATS when microservices).
- Never bake credentials into images or committed Compose files; document deploy, logs, backups, and rollback.
