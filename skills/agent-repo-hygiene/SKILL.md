---
name: agent-repo-hygiene
description: Concise root AGENTS.md, local task tracking, Git/worktree/runtime isolation, and pre-delivery cleanup. Use when scaffolding a repository or wrapping up a task.
---

# Agent Repo Hygiene

## Root `AGENTS.md` (~50–80 lines)

Every repository gets a concise root `AGENTS.md` with four sections and zero fluff:
1. **Ownership map**: one line per crate/app stating what belongs there and forbidden imports.
2. **Non-negotiable invariants**: bullet list of hard architectural, security, and verification rules.
3. **Feature change order**: exact dependency order (e.g. `core -> proofs -> app -> api -> ui` or `contracts -> proofs -> svc-* -> gateway -> ui`).
4. **Copy-paste verification commands**: exact fmt, clippy, test, proof-scope, UI build, and target build/dry-run commands.

## Code organization & commits

- **Avoid god files**: split modules, route handlers, services, contracts, and UI pages by domain/route/feature once a file approaches ~300–400 lines (never accumulate 600–1000-line `mod.rs`, `application.rs`, `lib.rs`, or `settings.tsx` catch-alls).
- **Gradual development & human-reviewable commits (`<750` LoC)**: develop in small, compiling, tested increments so a human can evaluate every commit one by one. Run `git commit` immediately after each small green slice (keep authored code under `<750` LoC per commit; commit lockfiles/dependency setup in dedicated `chore(deps)` commits). Scope parallel subagents to small reviewable slices (e.g., one contract crate, one service's domain+migrations, one UI screen) rather than a whole 3,000-line service or entire UI in one pass.
- **No fake in-browser mock backends**: never build a parallel `localStorage`/in-memory mock backend inside `ui/src/` to run E2E tests. Run Playwright/browser E2E against the real local backend/gateway, mocking only external third-party providers (like Resend) at the server boundary.

## Work tracking & isolation

- Track work in local Markdown files under `tasks/` with stable ID, title, status, acceptance criteria, and progress notes (awaiting review is not Done).
- Inspect existing listeners and containers before allocating free ports; use unique Compose project names; keep a local runtime record without secrets.
- Never commit `.env`, `.dev.vars`, secret files, or `.wrangler` / build artifacts.

## Pre-delivery cleanup

- Review every touched file and the final diff before delivery.
- Remove stray probe files, debug logs (`.kani-*.log`, `.vite-dev.log`, `.wrangler-dev.log`), dead code, unnecessary comments, casts, and duplication.
- Stop temporary background dev servers you started unless the user asked to leave them running.
- Report every verification check honestly; mark missing host tools (e.g. `cargo-kani`) as skipped, never passed.
