---
name: kani-verified-rust
description: Kani-verified Rust workspace structure, unforgeable capability tokens, symbolic proofs, and CI proof-scope enforcement. Use when scaffolding or modifying Rust domain invariants, authorization, proofs, or CI.
---

# Kani-Verified Rust Core

Keep pure domain invariants isolated, dependency-free, and machine-verified with Kani.

## Workspace layout

- Flat Cargo workspace: `members = ["crates/*"]`.
- Share code strictly via workspace crates — never `#[path = "..."]` outside a crate.
- **Modular monolith**: `crates/core` (Cargo package `app-core` — never name a package `core`, which shadows Rust's sysroot `::core` in `wasm-bindgen` and proc macros), `crates/proofs`, `crates/app`, `crates/api`.
- **Microservices**: `crates/contracts-common` (tiny shared primitives only: IDs, `Role`, `EventEnvelope`, `traceparent`, base capability primitives) plus per-service `crates/svc-*-contract` crates (each `default = []` zero-dep with optional `serde = ["dep:serde"]` enabled only by `gateway`/`svc-*`), `crates/proofs`, `crates/gateway`, `crates/svc-*`.

## Core invariants

1. `#![forbid(unsafe_code)]` at the crate root of `app-core` / `contracts-common` / `svc-*-contract`.
2. Zero runtime/I/O dependencies in `app-core` (and `default = []` in `contracts-common` and `svc-*-contract`).
3. **Kani-friendly fixed-size `Copy` primitives**: model verified IDs, tokens, scopes, and small bounded collections with fixed-size `Copy` types (`[u8; N]`, enums, bounded arrays, slices) rather than heap `String`/`Vec` equality or complex iterators. Heap `String` equality causes CBMC to stall or time out; fixed-size `Copy` types keep proofs fast (seconds) and tractable.
4. **Unforgeable capability tokens**: define private-field structs (e.g., `WorkspaceGrant`, `SessionGrant`, `IdentityCapability`) constructible only by checked `authorize(...)` / `verified_email(...)` functions. Every state-mutating method in `app`/`api`/`svc-*` must take a capability token parameter.

## Proofs crate (`crates/proofs`)

- Depends only on `app-core` (or `contracts-common` + `svc-*-contract` with default features).
- Configure `[lints.rust] unexpected_cfgs = { level = "warn", check-cfg = ['cfg(kani)'] }`.
- Write `#[kani::proof]` harnesses under `#[cfg(kani)]` using **symbolic `kani::any()` inputs** (not hardcoded test literals) covering all applicable core invariants:
  - RBAC/authorization matrix (no privilege escalation, non-owners denied, last-owner protection)
  - Capability token construction, expiry at exact deadline, and audience separation
  - Auth/OTP/session expiry, attempt-limit bounds, `auth_flow_mode` intent rules (`unified_auto_create` vs `separate_signin_signup`), and Google OAuth linking rules (requiring `email_verified === true` when `google_auto_link` is enabled, or rejecting with `account_not_linked` when disabled) when auth is present
  - Input validation / UTF-8 byte limits / ID format bounds
  - State machine transitions and event/idempotency invariants

## Proof-scope check & CI

Add `scripts/check-scope.sh` and `.github/workflows/ci.yml`:
- Fail if `\bunsafe\b` or `kani::(assume|proof)` appears in any `.rs` file outside `crates/proofs` (excluding `#![forbid(unsafe_code)]` attributes).
- Run `cargo fmt --all -- --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, `scripts/check-scope.sh`, and `cargo kani -p proofs --output-format terse` (skipping `cargo kani` locally only with an explicit skipped notice if `cargo-kani` is not installed). Do not run concurrent `cargo` builds against the same `target/` directory while `cargo kani` is running (use a separate `CARGO_TARGET_DIR` if running in parallel) to avoid Cargo lock contention.
