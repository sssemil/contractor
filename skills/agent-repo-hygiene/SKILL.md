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

## Work tracking & isolation

- Track work in local Markdown files under `tasks/` with stable ID, title, status, acceptance criteria, and progress notes (awaiting review is not Done).
- Inspect existing listeners and containers before allocating free ports; use unique Compose project names; keep a local runtime record without secrets.
- Never commit `.env`, `.dev.vars`, secret files, or `.wrangler` / build artifacts.

## Pre-delivery cleanup

- Review every touched file and the final diff before delivery.
- Remove stray probe files, dead code, unnecessary comments, casts, and duplication.
- Report every verification check honestly; mark missing host tools (e.g. `cargo-kani`) as skipped, never passed.
