---
name: rust-microservices
description: Multi-service Rust fleet architecture with shared contracts, gateway BFF, DB-per-service, and async eventing for VPS or Cloudflare Workers. Use when scaffolding or evolving microservices repos.
---

# Rust Microservices Fleet

## Topology

```text
crates/
  contracts-common/      # tiny shared primitives only: IDs, Role, EventEnvelope<T>, traceparent, base capabilities
  svc-auth-contract/     # owned by svc-auth: AuthSession, request/verify DTOs, IdentityCapability
  svc-auth/              # dedicated identity service (owns its own DB/migrations)
  svc-*-contract/        # owned by each domain service: versioned DTOs, events, service capabilities
  svc-*/                 # bounded-context domain services (each owns its own DB/migrations)
  proofs/                # Kani harnesses verifying contracts-common + svc-*-contract (default = [] zero-dep)
  gateway/               # public edge/BFF serving ui/, auth boundary, rate limits, W3C traceparent
```

## Hard boundaries

1. **Database-per-service**: Each `svc-*` owns its own database (dedicated D1 on CF; dedicated Postgres DB or isolated schema/role on VPS) and `migrations/`. Never cross-query another service's tables.
2. **Per-service contract ownership**: Keep `crates/contracts-common` minimal (only cross-cutting primitives that truly must be shared). Each service owns its own `crates/svc-*-contract` crate (`default = []` zero-dep, optional `serde` enabled only by `gateway`/`svc-*`) so parallel work on one service never collides with or recompiles unrelated services. Never use `#[path = ...]` across crates.
3. **Gateway trust boundary**:
   - `ui/` talks exclusively to `gateway`.
   - `gateway` enforces `Origin` CSRF checks, edge rate limits (keep dev rate limits configurable via env var with a generous default so automated E2E suites don't self-throttle, while testing rate-limit enforcement directly), validates or generates W3C `traceparent`, authenticates sessions, **strips client `Cookie` and inbound internal identity/capability headers**, and forwards verified identity/role/capability claims to private downstream services.
4. **Sync RPC + Async Events**:
   - **Cloudflare**: Private Service Bindings for synchronous calls; Cloudflare Queues for async domain events with idempotent consumers (dedupe table keyed by event ID). Multi-Worker local dev runs `wrangler dev -c crates/gateway/wrangler.toml -c crates/svc-*/wrangler.toml --persist-to .wrangler/state` (gateway first).
   - **VPS**: Typed internal HTTP/gRPC for synchronous calls; NATS JetStream with a transactional outbox and idempotent consumers (`processed_events` table). Ensure NATS connection has a bounded startup timeout so services stay healthy and retain outbox rows when NATS is temporarily unreachable.
5. **Internal service structure & file hygiene**:
   - Organize every `svc-*` into `domain/application/adapters/infra` with a `MemoryStore` adapter so `cargo test --workspace` exercises every service natively.
   - Use a tiny shared `crates/worker-kit` (Cloudflare) or `crates/http-kit` (VPS) crate to deduplicate HTTP/JSON/error/traceparent/capability middleware across `gateway` and `svc-*`.
   - Avoid god files: split `crates/gateway/src/routes/` by domain (`auth.rs`, `workspaces.rs`, etc.), split each `crates/svc-*-contract/src/` into `types.rs`, `rules.rs`, `rpc.rs`, `error.rs`, and split large `application` modules by use-case group.
