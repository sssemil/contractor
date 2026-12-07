---
name: rust-cloudflare-workers
description: Rust Cloudflare Workers with workers-rs, D1, KV, Durable Objects, and Static Assets. Use when building or modifying Rust Workers, Wrangler configs, D1 migrations, or wasm32 builds.
---

# Rust on Cloudflare Workers (`workers-rs`)

## Non-negotiable runtime rules

- Target `wasm32-unknown-unknown` with `worker` + `worker-build` + Wrangler.
- Use only Workers-native async I/O and bindings (D1, KV, Durable Objects, Queues, Service Bindings, Static Assets).
- **Never** add native OS TCP connection pools, external SQL/key-value servers, or container runtimes.
- Keep `default-members` in root `Cargo.toml` set to host-testable crates (`core`/`contracts`, `proofs`, `app`) so `cargo test` and `cargo clippy` run cleanly on native Linux/macOS, and lint/check Worker crates separately with `--target wasm32-unknown-unknown`.

## Storage ownership

- **D1 (`worker::d1`)**: Authoritative durable relational data. Keep ordered Wrangler SQL migrations in `migrations/` with `UNIQUE`/`CHECK` constraints mirroring core invariants. **Important**: SQLite `length()` counts characters, not UTF-8 bytes — use `length(CAST(col AS BLOB)) <= N` for byte-length `CHECK` parity with Rust slices.
- **KV (with TTL)**: Session cache and non-atomic ephemeral lookups only (KV is eventually consistent across PoPs).
- **Durable Objects**: Authoritative for **atomic single-use verification tokens** (consume + attempt tracking) and **atomic rate-limit counters**. Use SQLite-backed DOs (`new_sqlite_classes`).

## Static Assets & Wrangler config

- Serve the built `ui/dist` via `[assets]` with `not_found_handling = "single-page-application"` and `run_worker_first = ["/api/*"]`.
- Define explicit `staging` and `production` environments in `wrangler.toml` with separate D1/KV bindings and custom domain route.
- Store secrets via Wrangler secrets and ignored `.dev.vars` (provide `.dev.vars.example`).
- When launching `worker-build` from a workspace root, set the crate working directory explicitly in `[build] command`.
- Verify with `cargo check --target wasm32-unknown-unknown`, `worker-build --release`, `wrangler deploy --dry-run`, SQLite constraint tests on migrations, and local `wrangler dev`.
