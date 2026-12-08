---
name: rust-cloudflare-workers
description: Rust Cloudflare Workers with workers-rs, D1, KV, Durable Objects, and Static Assets. Use when building or modifying Rust Workers, Wrangler configs, D1 migrations, or wasm32 builds.
---

# Rust on Cloudflare Workers (`workers-rs`)

## Non-negotiable runtime rules

- Target `wasm32-unknown-unknown` with `worker` + `worker-build` + Wrangler.
- Use only Workers-native async I/O and bindings (D1, KV, Durable Objects, Queues, Service Bindings, Static Assets).
- **Never** add native OS TCP connection pools, external SQL/key-value servers, or container runtimes.
- Keep `default-members` in root `Cargo.toml` set to host-testable crates (`core`/`contracts-common`/`svc-*-contract`, `proofs`, `app`) so `cargo test` and `cargo clippy` run cleanly on native Linux/macOS, and lint/check Worker crates separately with `--target wasm32-unknown-unknown`.
- Wire production Worker routes through the same generic `application` service structs (`Service<D1Store, DoGuard, ...>`) that `MemoryStore` tests exercise — never duplicate domain or authorization logic directly in Worker route handlers.
- Match the `worker` crate minor version to the installed `worker-build` binary (e.g., `worker = "0.9"` with `worker-build` 0.9), and set `[build] cwd = "."` with `command = "worker-build --release"` in each Worker's `wrangler.toml` so builds work identically whether Wrangler is invoked from the repo root (`-c crates/<worker>/wrangler.toml`) or from inside `crates/<worker>/`.
- In multi-Worker fleets, extract shared HTTP/JSON/error/traceparent/capability glue into a tiny `crates/worker-kit` crate instead of duplicating it across Workers.

## Storage ownership

- **D1 (`worker::d1`)**: Authoritative durable relational data. Keep ordered Wrangler SQL migrations in `migrations/` with `UNIQUE`/`CHECK` constraints mirroring core invariants. **Important**: SQLite `length()` counts characters, not UTF-8 bytes — use `length(CAST(col AS BLOB)) <= N` for byte-length `CHECK` parity with Rust slices.
- **KV (with TTL)**: Session cache and non-atomic ephemeral lookups only (KV is eventually consistent across PoPs).
- **Durable Objects**: Authoritative for **atomic single-use verification tokens** (consume + attempt tracking) and **atomic rate-limit counters**. Use SQLite-backed DOs (`new_sqlite_classes`).

## Email Service (`[[send_email]]`) & Static Assets

- **Cloudflare Email Service** (default on `kani-cf*` presets, with optional Resend fallback): bind `[[send_email]] name = "EMAIL"` and `EMAIL_FROM` in `svc-auth/wrangler.toml` (or `crates/api/wrangler.toml`). Pass `to: ["user@example.com"]` as a **string array** in the Workers `send_email` payload (recipient objects require a display name). Include **Cloudflare Dashboard → Compute → Email Service → Email Sending → Onboard Domain** in the deployment checklist.
- Serve the built `ui/dist` via `[assets]` with `not_found_handling = "single-page-application"` and `run_worker_first = ["/api/*"]`.
- Define explicit `staging` and `production` environments in `wrangler.toml` with separate D1/KV bindings and custom domain route.
- Store secrets via Wrangler secrets and ignored `.dev.vars` (provide `.dev.vars.example`).
- Keep `[build]` CWD-independent (`cwd = "."`, `command = "worker-build --release"`) so both root-level `-c` invocations and crate-local `wrangler` commands work.
- Smoke-test `wrangler dev` on a minimal `GET /api/health` gateway skeleton early (before wiring all downstream routes and bindings) and avoid holding heavy JS/Wasm handles across `.await` points unnecessarily.
- Verify with `cargo check --target wasm32-unknown-unknown`, `worker-build --release`, `wrangler deploy --dry-run`, SQLite constraint tests on migrations, and local `wrangler dev`.
