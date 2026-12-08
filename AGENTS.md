# Contractor — Agent Guide

## Repository map

- `src/recipe/config.ts`: Zod schema (`RecipeConfig`, `moduleIds`, `backend`, `rustArchitecture`) and `defaultRecipe()`. Forward-only schema — no legacy v1 compatibility shims.
- `src/recipe/catalog.ts`: Module metadata, groups, dependencies, and target exclusions.
- `src/recipe/presets.ts`: Built-in stack presets (`saas-vps`, `saas-cf`, `kani-vps`, `kani-cf`, `kani-vps-services`, `kani-cf-services`, etc.).
- `src/recipe/skills.ts`: Skill catalog entries pointing to `sssemil/contractor` and external repos.
- `src/recipe/contract.ts`: Markdown contract generator (`buildContract`).
- `src/components/`: React configurator UI, preset picker, preview, and export controls.
- `skills/<skill>/SKILL.md`: Self-contained engineering skills installed via `npx skills add https://github.com/sssemil/contractor --skill <name>`. Keep all skills inside this repo — never modify sibling repos.
- `tests/builder.spec.ts`: Playwright E2E suite for the configurator UI.

## Verification commands

```sh
pnpm check       # typecheck, eslint, vitest, production build
pnpm test:e2e    # Playwright UI tests
```

Update Vitest snapshots after intentional contract text changes with `pnpm vitest run -u`.

## Raw-contract E2E testing setup

To test a generated contract end-to-end the way a user pastes it into a coding agent:

1. **Generate the verbatim contract** from `buildContract` using a preset (e.g. `kani-cf-services`) and a concrete product brief (default benchmark: **PulseFleet CF** — multi-tenant B2B SaaS API keys + Cloudflare Queues alerts on Cloudflare Workers microservices, `emailFrom: "noreply@pulsefleet.example.com"`).
   - Never add extra wrapper instructions, hints, or environment workarounds around the generated Markdown — pass the exact `buildContract(config).markdown` output verbatim.
   - Make sure any changes to `skills/*/SKILL.md` are pushed to `origin/main` first so `npx skills add https://github.com/sssemil/contractor --skill ...` fetches the latest versions.
2. **Launch an isolated scratch thread** via `t3_thread_launch`:
   - `scratch: true` (creates a fresh empty git directory under `~/.y3/scratch/...` so the agent cannot edit `/home/user/Works/contractor` or other repos).
   - `runtimeMode: "full-access"`, `interactionMode: "default"`.
   - `modelSelection`: `{ provider: "acpRegistry", instanceId: "deepseek-harness", model: "[\"deepseek-official\",\"deepseek-flash\"]" }` (or another target provider/model when benchmarking).
   - `message`: the verbatim contract Markdown.
3. **Monitor with a 15-minute check-in** via `schedule_task` (`{ type: "interval", everyMs: 900000 }`, bound to the coordinator thread) that calls `t3_thread_read` on the scratch thread, reports progress/blockers, and deletes itself once the run reaches `completed`, `failed`, or `cancelled`.
4. **Post-run audit** on the scratch workspace:
   - Check git history (incremental `<750` LoC commits vs. monolithic dump), largest file sizes (no god files >400 lines), `cargo fmt`/`clippy`/`test`/`kani`, `wrangler.toml` CWD independence, UI automated tests, and leftover logs/processes.
