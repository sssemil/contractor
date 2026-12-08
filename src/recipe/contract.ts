import { modules } from './catalog';
import type { ModuleId, RecipeConfig, SourceId } from './config';
import { blockSources, resolveRecipe, type Resolution } from './resolve';
import { skillIds, skills, skillUrl } from './skills';

export const sections = [
  'Product brief', 'Stack and structure', 'Infrastructure', 'Authentication',
  'UI / UX', 'Working rules', 'Acceptance requirements',
] as const;
export type Section = typeof sections[number];
export interface ContractBlock {
  id: string;
  section: Section;
  markdown: string;
  sources: SourceId[];
}
interface Context {
  config: RecipeConfig;
  resolved: Resolution;
}
interface Template {
  section: Section;
  title: string;
  render: (context: Context) => string;
}

const paragraphs = (...parts: string[]) => parts.filter(Boolean).join('\n\n');
const literal = (value: string) => value.replace(/[\\\u0060*_{}[\]<>()#+.!|~-]/g, '\\$&');
const valueOr = (value: string, placeholder: string) => literal(value.trim() || placeholder);
const field = (label: string, value: string) => value.trim()
  ? '### ' + label + '\n\n' + value.trim().split('\n').map((line) => '> ' + literal(line)).join('\n')
  : '';
const trackerName = (config: RecipeConfig) => ({
  none: 'the task', jira: 'the Jira ticket', linear: 'the Linear issue', markdown: 'the local Markdown ticket',
})[config.workflow.tracker];

const templates: Record<ModuleId, Template> = {
  monorepo: {
    section: 'Stack and structure', title: 'Workspace',
    render: () => 'Use a pnpm workspace managed by Turborepo. Put the application in apps/web and shared UI and domain code in packages/ui and packages/core. Keep build, typecheck, lint, and test tasks scoped to actual packages; do not create empty services.',
  },
  database: {
    section: 'Stack and structure', title: 'Persistence',
    render: ({ config }) => {
      if (config.backend === 'rust') {
        const micro = config.rustArchitecture === 'microservices';
        if (config.deployment.target === 'workers') {
          return micro
            ? 'Use database-per-service Cloudflare D1 via `worker::d1`: each `crates/svc-*` owns its own D1 database and ordered Wrangler SQL migrations (`crates/svc-*/migrations`) with `UNIQUE`/`CHECK` constraints mirroring contract invariants (use `length(CAST(... AS BLOB))` for byte-length checks). Never cross-query another service’s D1 database. Use local Wrangler D1 for development and separate bindings/databases for staging and production; document local and remote migration commands.'
            : 'Use Cloudflare D1 via `worker::d1` with ordered Wrangler SQL migrations in `crates/api/migrations` and `UNIQUE`/`CHECK` constraints mirroring core invariants (use `length(CAST(... AS BLOB))` for byte-length checks). Use local Wrangler D1 for development and separate bindings and databases for staging and production; document local and remote migration commands and apply migrations only to the intended environment.';
        }
        return micro
          ? 'Use Postgres with SQLx using database-per-service (or schema-per-service with isolated credentials): each `crates/svc-*` owns its own ordered, idempotent SQL migrations (`crates/svc-*/migrations`) and `UNIQUE`/`CHECK` constraints mirroring contract invariants, with zero cross-service table queries. Read per-service `DATABASE_URL` from ignored local env files or mounted secrets, and keep builds working offline (`SQLX_OFFLINE=true`, committing `.sqlx/` via `cargo sqlx prepare` when using compile-time macros). Document DB setup, `sqlx migrate run`, and metadata refresh; keep dev and prod data separate.'
          : 'Use Postgres with SQLx. Keep ordered, idempotent SQL migrations in `crates/api/migrations` with `UNIQUE`/`CHECK` constraints mirroring core invariants. Read `DATABASE_URL` from an ignored local env file or deployment secrets, and keep builds working offline (`SQLX_OFFLINE=true`, committing `.sqlx/` via `cargo sqlx prepare` when using compile-time macros). Document DB setup, `sqlx migrate run`, and metadata refresh; keep dev and prod data separate.';
      }
      return config.deployment.target === 'workers'
        ? 'Use Cloudflare D1 with Drizzle and its D1 adapter. Keep the schema and migrations in the repository. Use local Wrangler D1 for development and separate bindings and databases for staging and production. Document local and remote migration commands; apply migrations only to the intended environment.'
        : 'Use Postgres with Drizzle. Keep the schema and generated migrations in the repository. Read the connection string from DATABASE_URL, supplied through an ignored local environment file or deployment secrets. Document database creation and migration commands. Keep development and production data separate.';
    },
  },
  redis: {
    section: 'Stack and structure', title: 'Cache',
    render: ({ config }) => config.backend === 'rust'
      ? 'Use Redis via `redis::aio::ConnectionManager` (`REDIS_URL`). Use `GETDEL` for atomic single-use tokens and atomic Lua scripts for versioned cache, compare-and-delete code verification, and rate-limit rules. Set explicit TTLs and cache-miss behavior; never treat cached values as durable data. Document local startup/connection.'
      : 'Use Redis only for explicitly needed cache or coordination behavior. Configure REDIS_URL through environment variables. Define expiration and cache-miss behavior; do not treat cached values as durable product data. Document how to start or connect to the development instance.',
  },
  kani: {
    section: 'Stack and structure', title: 'Kani verified core',
    render: ({ config }) => config.backend === 'rust' && config.rustArchitecture === 'microservices'
      ? 'Keep `crates/contracts-common` (tiny cross-cutting primitives only: IDs, roles, event envelopes, `traceparent`, base capability primitives) and per-service `crates/svc-*-contract` crates zero-dependency by default (`default = []`, with an optional `serde` feature enabled only by `gateway`/`svc-*`), `#![forbid(unsafe_code)]`, and pure production code—implementing versioned wire types, domain/authz invariants, idempotency rules, and unforgeable private-field capability tokens over fixed-size `Copy` primitives (`[u8; N]`, enums, bounded arrays) and slices rather than heap `String`/`Vec` equality so CBMC stays fast and tractable. Place all `#[kani::proof]` harnesses in `crates/proofs` (package `proofs`, depending only on `contracts-common` and `svc-*-contract` with default features, `check-cfg = [\'cfg(kani)\']`), using symbolic `kani::any()` inputs (not hardcoded literals) to verify authz, capability gating, validation bounds, and event/idempotency invariants through their public APIs. Gate every state mutation in `crates/svc-*` by requiring a contract capability token. Wire `cargo kani -p proofs` and a proof-scope check (failing if `unsafe` or `kani::assume` appears anywhere outside `crates/proofs`) into local verification scripts and `.github/workflows/ci.yml`.'
      : 'Keep `crates/core` (package `app-core`, avoiding the name `core` so it never shadows Rust’s sysroot `::core`) zero-dependency, `#![forbid(unsafe_code)]`, and pure production code—implementing domain, authorization, validation, and state-transition functions over fixed-size `Copy` primitives (`[u8; N]`, enums, bounded arrays) and slices rather than heap `String`/`Vec` equality so CBMC stays fast and tractable, with unforgeable private-field capability/decision tokens. Place all `#[kani::proof]` harnesses in a sibling crate `crates/proofs` (package `proofs`, depending only on `app-core`, with `check-cfg = [\'cfg(kani)\']`), using symbolic `kani::any()` inputs (not hardcoded literals) to verify authz, capability gating, validation bounds, and state transitions through `app-core`’s public API. Gate every state mutation in `crates/app` and `crates/api` by requiring an `app-core` capability token. Wire `cargo kani -p proofs` and a proof-scope check (failing if `unsafe` or `kani::assume` appears anywhere outside `crates/proofs`) into local verification scripts and `.github/workflows/ci.yml`.',
  },
  docker: {
    section: 'Infrastructure', title: 'Containers',
    render: ({ resolved, config }) => paragraphs(
      config.backend === 'rust'
        ? (config.rustArchitecture === 'microservices'
          ? (config.deployment.target === 'vps'
            ? 'Provide multi-stage Rust builder Dockerfiles (`SQLX_OFFLINE=true`) copying each release service binary (`gateway`, `svc-*`) and its migrations into minimal non-root runtime images with health checks, alongside the `ui/` build and Docker Compose running `gateway`, `svc-*`, NATS JetStream, and mounted secrets outside images.'
            : 'Provide Docker Compose for local services (including NATS JetStream and selected databases/caches) plus container builds for `gateway` and `svc-*`, while keeping services runnable directly with `cargo run -p <service>` and `ui/` with `pnpm --dir ui dev`.')
          : (config.deployment.target === 'vps'
            ? 'Provide a multi-stage Rust builder Dockerfile (`SQLX_OFFLINE=true`) copying the release `crates/api` binary and `crates/api/migrations` into a minimal non-root runtime image with a health check, alongside the `ui/` build and Docker Compose with secrets mounted outside the image.'
            : resolved.active.has('database') || resolved.active.has('redis')
              ? 'Provide Docker Compose for local development services. Keep `crates/api` runnable directly with `cargo run -p api` and `ui/` with `pnpm --dir ui dev`.'
              : 'Provide a multi-stage Rust Dockerfile (`SQLX_OFFLINE=true`) and Compose service for local container runs, while keeping `crates/api` runnable with `cargo run -p api` and `ui/` with `pnpm --dir ui dev`.'))
        : (config.deployment.target === 'vps'
          ? 'Provide a multi-stage application Dockerfile and Docker Compose deployment. Run the production Node.js build with a non-root user, a health check, and persistent storage only where needed.'
          : resolved.active.has('database') || resolved.active.has('redis')
            ? 'Provide Docker Compose for local development services. Keep the application runnable directly with pnpm dev.'
            : 'Provide a Dockerfile and Compose service for the application so it can run locally in a container. Also keep it runnable directly with pnpm dev.'),
      (config.backend === 'rust' ? 'Include only the selected backing services' : 'Include only the selected services') +
        (resolved.active.has('database') || resolved.active.has('redis')
          ? ': ' + [resolved.active.has('database') ? 'Postgres' : '', resolved.active.has('redis') ? 'Redis' : ''].filter(Boolean).join(' and ')
          : '') + '. Document service start, stop, logs, and data-volume behavior. Do not include credentials in images or committed Compose files.',
    ),
  },
  auth: {
    section: 'Authentication', title: 'Authentication foundation',
    render: ({ config, resolved }) => {
      const linkRule = resolved.active.has('google') && config.googleAutoLink
        ? 'automatically link Google OAuth to an existing account with the same verified email (`email_verified === true`), while rejecting unverified OAuth emails'
        : 'block unlinked cross-provider email collisions (`account_not_linked`)';
      const flowRule = config.authFlowMode === 'unified_auto_create'
        ? 'Use `auth_flow_mode: unified_auto_create` (single entry screen, no Sign in / Sign up tabs): both Email OTP and Google OAuth create a verified account on first login or sign into the existing account on return, and ' + linkRule + '. After first-time sign-in whenever `session.user.onboardingComplete === false`, route to the onboarding step backed by `POST /api/auth/complete-onboarding` (persisting display name, optional `@handle`, `onboarding_complete = 1`, `terms_accepted_at`, `terms_version`, and `privacy_version`, and refreshing the session cache) and scaffold real `/terms` and `/privacy` routes.'
        : 'Use `auth_flow_mode: separate_signin_signup`: enforce strict `signin` vs `signup` intents (never auto-creating accounts on `signin`) and ' + linkRule + '.';
      const displayNameAndShell = 'Never hardcode generic placeholder display names (such as `"Learner"` or `"User"`): derive initial display names from OAuth `profile` claims or the email local-part (left of `@`, trimmed and safely bounded to the DB byte limit), with the same email local-part fallback in UI components. Ship the standard sidebar-footer Account Popover and dual-pane Account Settings modal (profile photo/deterministic geometric avatar picker, editable name, email, linked accounts, and sign-in & active sessions via `GET /api/auth/sessions` and `DELETE /api/auth/sessions/:id`).';
      if (config.backend === 'rust') {
        const micro = config.rustArchitecture === 'microservices';
        if (config.deployment.target === 'workers') {
          return paragraphs(
            micro
              ? 'Implement modular Rust-native auth in dedicated `crates/svc-auth` (mounted externally via `crates/gateway` under `/api/auth/*` over Service Bindings) behind `AuthStore` and `TokenStore` traits (D1 owns `users`/`sessions`; KV with TTL caches sessions; Durable Objects are authoritative for atomic single-use verification tokens and rate limits; plus an in-memory `MemoryStore` for fast native `cargo test` runs), using Web Crypto and `workers-rs`. Enforce authentication at `crates/gateway` with a typed `AuthSession` guard and propagate verified `contracts` capability claims to downstream `svc-*` Workers. Configure signing secrets via Wrangler secrets, base URL, trusted origins, and secure `HttpOnly`/`SameSite` session cookies per environment. Enable only selected login methods; provide session-aware navigation, signout, protected routes, and post-login redirect preservation.'
              : 'Implement modular Rust-native auth in `crates/app` (mounted by `crates/api` under `/api/auth/*`) behind `AuthStore` and `TokenStore` traits (D1 owns `users`/`sessions`; KV with TTL caches sessions; Durable Objects are authoritative for atomic single-use verification tokens and rate limits; plus an in-memory `MemoryStore` in `crates/app` for fast native `cargo test -p app-core -p app` runs), using Web Crypto and `workers-rs`. Enforce authentication on protected routes with a typed `AuthSession` guard and gate mutations through `app-core` capability tokens. Configure signing secrets via Wrangler secrets, base URL, trusted origins, and secure `HttpOnly`/`SameSite` session cookies per environment. Enable only selected login methods; provide session-aware navigation, signout, protected routes, and post-login redirect preservation.',
            flowRule,
            displayNameAndShell,
          );
        }
        return paragraphs(
          micro
            ? 'Implement modular Rust-native auth in dedicated `crates/svc-auth` (exposed externally via `crates/gateway` under `/api/auth/*`) behind `AuthStore` and `TokenStore` traits (backed by `svc-auth`’s own Postgres `users`/`sessions`/`verifications` tables' +
              (resolved.active.has('redis') ? ', Redis for ephemeral tokens and rate limits' : '') +
              ', and an in-memory `MemoryStore` for fast `cargo test` runs). Enforce authentication at `crates/gateway` with a typed `AuthSession` extractor and propagate verified `contracts` capability claims to downstream `svc-*` services. Configure signing secrets, base URL, trusted origins, and secure `HttpOnly`/`SameSite` session cookies per environment. Enable only selected login methods; provide session-aware navigation, signout, protected routes, and post-login redirect preservation.'
            : 'Implement modular Rust-native auth in `crates/app` (mounted by `crates/api` under `/api/auth/*`) behind `AuthStore` and `TokenStore` traits (backed by Postgres app-owned `users`/`sessions`/`verifications` tables' +
              (resolved.active.has('redis') ? ', Redis for ephemeral tokens and rate limits' : '') +
              ', and an in-memory `MemoryStore` in `crates/app` for fast `cargo test -p app-core -p app` runs). Enforce authentication on protected routes with a typed `AuthSession` extractor and gate mutations through `app-core` capability tokens. Configure signing secrets, base URL, trusted origins, and secure `HttpOnly`/`SameSite` session cookies per environment. Enable only selected login methods; provide session-aware navigation, signout, protected routes, and post-login redirect preservation.',
          flowRule,
          displayNameAndShell,
        );
      }
      return paragraphs(
        'Use Better Auth with its Drizzle adapter and ' +
          (config.deployment.target === 'workers' ? 'D1' : 'Postgres') +
          '. Configure BETTER_AUTH_SECRET, the application base URL, trusted origins, and secure session cookies per environment. Enable only the selected login methods. Provide session-aware navigation, signout, protected routes, and appropriate server-side authorization. Preserve the intended post-login destination.',
        flowRule,
        displayNameAndShell,
      );
    },
  },
  email: {
    section: 'Infrastructure', title: 'Email delivery',
    render: ({ config, resolved }) => {
      const wranglerFile = config.backend === 'rust'
        ? (config.rustArchitecture === 'microservices' ? '`crates/svc-auth/wrangler.toml`' : '`crates/api/wrangler.toml`')
        : '`wrangler.toml`';
      return paragraphs(
        resolved.emailProvider === 'cloudflare_email_service'
          ? 'Use Cloudflare Email Service natively via `[[send_email]] name = "EMAIL"` and `EMAIL_FROM` set to ' +
            valueOr(config.emailFrom, '<verified sender address>') +
            ' in ' + wranglerFile +
            ' (with optional Resend fallback when `RESEND_API_KEY` is configured). In the Workers `send_email` payload, pass `to: ["user@example.com"]` as a string array (recipient objects require a display name). Include the Cloudflare Dashboard onboarding step (**Compute → Email Service → Email Sending → Onboard Domain**) and DNS verification in the deployment checklist.'
          : 'Use Resend for transactional email. Configure RESEND_API_KEY as a secret and EMAIL_FROM as ' +
            valueOr(config.emailFrom, '<verified sender address>') + '. Verify the sender domain and document its DNS requirements.',
        'Write concise, accessible email templates for the selected authentication flows. For local development, document how to configure a test sender; show an actionable configuration error when email is unavailable. Never claim that an email was sent when the provider rejected it. Keep tokens and codes out of committed files and logs.',
      );
    },
  },
  password: {
    section: 'Authentication', title: 'Email and password',
    render: ({ config }) => config.backend === 'rust'
      ? 'Provide distinct signup and signin flows, email verification and resend, forgot-password, and reset-password screens. ' +
        (config.deployment.target === 'workers'
          ? 'Hash passwords with Web Crypto PBKDF2 and manage tokens and sessions through Rust-native auth traits backed by D1 and KV/Durable Objects.'
          : 'Hash passwords with Argon2id and manage tokens and sessions through Rust-native auth traits.') +
        ' Cover invalid credentials, duplicate signup, unverified email, expired links, and retry states without revealing whether an arbitrary address has an account. After signup, explain the verification step; after password reset, return users to signin.'
      : 'Provide distinct signup and signin flows, email verification and resend, forgot-password, and reset-password screens. Use Better Auth for hashing, tokens, and session handling. Cover invalid credentials, duplicate signup, unverified email, expired links, and retry states without revealing whether an arbitrary address has an account. After signup, explain the verification step; after password reset, return users to signin.',
  },
  emailCode: {
    section: 'Authentication', title: 'Email code',
    render: ({ config, resolved }) => {
      const intentRule = config.authFlowMode === 'unified_auto_create'
        ? 'Use the unified single-screen passwordless flow (`unified_auto_create`): verifying the 6-digit code creates a verified account on first login (deriving initial display name from the email local-part) or signs into the existing account on return.'
        : 'Separate signin from signup (`separate_signin_signup`): never auto-create accounts on signin.';
      if (config.backend === 'rust') {
        return 'Implement a passwordless 6-digit email code flow behind auth traits with short-lived, single-use tokens (' +
          (config.deployment.target === 'workers'
            ? 'Durable Objects for atomic consumption and rate limits'
            : resolved.active.has('redis') ? 'Redis `GETDEL` or atomic Lua compare-and-delete' : 'transactional Postgres') +
          '). ' + intentRule + ' Provide email entry, 6 individual single-digit code slots (paste-all, auto-advance, backspace), 30-second resend countdown, expiration, invalid-code, and retry states, rate-limit requests and verifications, and return to the intended destination.';
      }
      return 'Use the Better Auth email OTP flow with short-lived, single-use 6-digit codes. ' + intentRule + ' Provide email entry, 6 individual single-digit code slots (paste-all, auto-advance, backspace), 30-second resend countdown, expiration, invalid-code, and retry states. Rate-limit code requests and verification attempts. After verification, continue to the intended destination.';
    },
  },
  google: {
    section: 'Authentication', title: 'Google login',
    render: ({ config, resolved }) => paragraphs(
      (config.backend === 'rust'
        ? 'Add Rust-native Google OAuth 2.0 behind clean trait boundaries (with PKCE and state validation), requesting `scope=openid email profile` and extracting the user’s `name` (and optional avatar URL) from Google claims—falling back to the email local-part if `name` is omitted, never a hardcoded placeholder.'
        : 'Add Google OAuth through Better Auth, requesting `scope=openid email profile` and extracting the user’s `name` (and optional avatar URL) from Google claims—falling back to the email local-part if `name` is omitted, never a hardcoded placeholder.') +
        (config.authFlowMode === 'unified_auto_create'
          ? ' Under `unified_auto_create`, first-time Google login creates a verified account (then enters onboarding when `onboardingComplete === false`) and returning Google login signs into the existing account.'
          : ' Under `separate_signin_signup`, enforce distinct signin vs signup intent.') +
        ' Document Google Cloud OAuth consent setup, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and the exact authorized origins and callback URLs for local, staging, and production environments. Keep secrets in ignored local files or deployment secrets. If credentials are missing, mark Google login unavailable with setup instructions.',
      config.googleAutoLink
        ? 'Handle canceled consent and provider errors. Auto-link Google to an existing account when Google returns `email_verified === true` and the normalized email matches (create the linked `google` provider record and issue a session); reject unverified OAuth emails.'
        : 'Handle canceled consent and provider errors, and block unlinked cross-provider email collisions (`account_not_linked`) instead of merging unrelated identities.',
      resolved.active.has('chromium')
        ? 'Use the selected persistent Chromium session for Google Console and consent setup. The user completes password and MFA prompts directly in that browser.'
        : 'Have the user complete provider authentication and MFA in their own browser when needed.',
    ),
  },
  git: {
    section: 'Working rules', title: 'Git repository',
    render: ({ config }) => paragraphs(
      'If the project is not already a Git repository, initialize it and establish the initial branch. Preserve existing history and unrelated changes. Develop gradually so a human can review every commit one by one: commit immediately after each small, green, self-contained slice (target <750 LoC of authored code per commit; put lockfiles and dependency setup in their own `chore(deps)` commits). Never write thousands of LoC across a whole service or UI before committing, and never retroactively slice a monolithic dump at the end. Add appropriate ignore rules for dependencies, build output, environment files, and runtime state.',
      config.workflow.remote.trim()
        ? 'Use this repository remote: ' + valueOr(config.workflow.remote, '') + '. Inspect existing remotes before adding or changing one; do not overwrite a different remote without resolving the conflict.'
        : 'Leave the remote unset until a repository URL is supplied.',
    ),
  },
  worktrees: {
    section: 'Working rules', title: 'Isolated worktrees',
    render: ({ config }) => 'Work on a dedicated branch in a separate worktree for ' + trackerName(config) +
      '. Use a project-specific directory under ~/.codex/worktrees/[project]/[branch]. Record the base revision and check ownership before reusing a worktree. Preserve unrelated work and services.',
  },
  runtime: {
    section: 'Working rules', title: 'Runtime isolation',
    render: () => 'Inspect existing listeners and containers before allocating free ports. Use a unique Compose project when containers are selected; check rendered port mappings, names, volumes, and networks. Verify actual bindings after startup. Keep a local runtime record with URLs, resource names, and scoped start/stop commands, excluding secrets. Configure APIs, WebSockets, and auth callbacks for the actual review origin.',
  },
  subagents: {
    section: 'Working rules', title: 'Parallel subagents',
    render: () => 'Actively delegate independent, non-overlapping slices of work in parallel when safe (such as sibling contract crates, individual service layers, individual UI screens, migrations, tests, or research) instead of doing them sequentially, running up to N subagents concurrently where N is the host’s CPU core count (check via `nproc` or equivalent). Keep each subagent’s slice small and human-reviewable (<750 LoC, not "build the entire UI" or an entire multi-thousand-line service in one shot) so each completed slice can be verified and committed one by one. Use your agent’s native subagent tool, or fall back to `delegate_task` if your harness does not expose a native subagent tool. Give each subagent disjoint file ownership and clear acceptance criteria, then integrate, verify, and commit each slice yourself.',
  },
  chromium: {
    section: 'Working rules', title: 'Persistent Chromium',
    render: ({ resolved }) => paragraphs(
      'Create a persistent project browser profile at [project-root]/.chromium, excluded from Git and restricted to its owner. Share the same visible session with the user for account setup and consent. Bind Chrome DevTools Protocol to loopback on an available port. Record scoped startup instructions and runtime details under .chromium. Reuse this profile across worktrees, preserve it during task cleanup, and detach automation clients without closing the user’s browser.',
      'The user completes passwords and MFA. Keep cookies, tokens, passwords, and client secrets out of commits, tickets, and logs.',
      resolved.active.has('tailnet')
        ? 'If remote browser control is needed, expose CDP only through a scoped, authenticated tailnet route. Record the actual reachable endpoint and verify it; never expose CDP publicly.'
        : '',
    ),
  },
  tailnet: {
    section: 'Working rules', title: 'Tailnet review access',
    render: () => 'Use Tailscale to provide a durable review URL reachable by the user’s authorized tailnet devices. Inspect existing routes before adding a project-scoped route. Keep the review instance running until task wrap-up. Verify the exact URL and peer access where possible; report access requirements and unverified limits. Record a scoped stop command and preserve unrelated routes.',
  },
  cleanup: {
    section: 'Working rules', title: 'Code cleanup',
    render: () => 'Avoid god files: keep modules, route handlers, services, contracts, and UI pages small and cohesive (split by domain/route/feature once a file approaches ~300–400 lines rather than accumulating 600–1000-line catch-all files). Before delivery, review every touched file and the final diff. Remove stray debug logs, temporary files, dead code, unnecessary generated comments, defensive checks, casts, abstractions, and duplication, and stop temporary local dev servers you started unless asked to leave them running. Follow surrounding conventions and keep the implementation proportional to the problem.',
  },
  verification: {
    section: 'Acceptance requirements', title: 'Verification',
    render: ({ resolved }) => paragraphs(
      'Run the project’s type checks, linting, relevant automated tests (including automated end-to-end/browser tests running against the real local backend/gateway—never ship a fake in-browser mock backend or `localStorage` DB in `ui/src/` to fake E2E; mock only external third-party providers like email at the server boundary), and production build. Exercise the requested MVP journeys with safe data, including desktop/mobile layouts and loading, empty, error, and success states. Fix scoped defects and rerun affected checks. Report exactly which checks passed and any incomplete checks.',
      resolved.active.has('kani')
        ? 'Include `cargo kani -p proofs` and the `unsafe`/`kani::assume` scope check outside `crates/proofs` in the verification run.'
        : '',
      resolved.active.has('auth')
        ? 'Verify every selected authentication method end to end, including signout, protected-route access, invalid or expired credentials, and the return destination. Distinguish mocked provider checks from live provider verification.'
        : '',
      'Confirm the chosen deployment recipe builds and starts in its intended runtime. Document required configuration and migrations without claiming an unperformed deployment succeeded.',
    ),
  },
  demo: {
    section: 'Acceptance requirements', title: 'Demo evidence',
    render: ({ config }) => paragraphs(
      'Record a playable final demo and screenshots of the acceptance journey. Inspect frames for functional defects, spacing, clipping, and readability. Leave at least 800 ms between interactions and keep typing or narration at no more than 100 words per minute. Retain evidence and the tested revision outside temporary output.',
      config.workflow.tracker === 'jira' || config.workflow.tracker === 'linear'
        ? 'Attach the useful evidence and acceptance results to ' + trackerName(config) + ' and verify attachment accessibility.'
        : 'Record evidence locations alongside the task results.',
      'Documentation-only changes need a reviewed diff and applicable checks, without a video or running instance.',
    ),
  },
  wrapup: {
    section: 'Working rules', title: 'Ticket wrap-up',
    render: ({ config, resolved }) => paragraphs(
      'An explicit user request to wrap up ' + trackerName(config) + ' authorizes the completion sequence. Complete verification and resolve scoped findings first; keep the task open if required checks remain incomplete.',
      resolved.active.has('git')
        ? 'After verification, the wrap-up request authorizes merging the task branch into the main branch. Verify the merge before marking work complete. Deployment requires separate authorization.'
        : 'Mark the task complete only after verification. This recipe has no Git merge workflow; deployment requires separate authorization.',
      'Remove only worktrees, services, containers, and routes created for this task, after preserving evidence and unrelated work. Preserve the shared Chromium profile when selected. Verify cleanup and report the resulting status, references, and remaining resources.',
    ),
  },
};

export function buildContract(config: RecipeConfig) {
  const resolved = resolveRecipe(config);
  const blocks: ContractBlock[] = [];
  const add = (id: string, section: Section, markdown: string, sources: SourceId[]) => {
    if (markdown) blocks.push({ id, section, markdown, sources: [...new Set(sources)] });
  };
  const title = (config.product.name.trim() || 'Untitled project').replace(/[\r\n]+/g, ' ') + ' — Project contract';
  add('product', 'Product brief', paragraphs(
    'Build the project described below from a fresh repository. Treat this contract as the project brief. Keep the implementation self-contained; do not depend on another project’s source code or private configuration.',
    field('Purpose', config.product.description || '[Describe the product to complete this brief.]'),
    field('Intended users', config.product.audience),
    field('MVP requirements', config.product.requirements),
    field('Out of scope', config.product.exclusions),
  ), ['product']);
  const target = config.deployment.target;
  const micro = config.backend === 'rust' && config.rustArchitecture === 'microservices';
  add('baseline', 'Stack and structure',
    config.backend === 'rust'
      ? (micro
        ? (target === 'workers'
          ? 'Use a flat Cargo workspace (`members = ["crates/*"]`) structured as Cloudflare Workers microservices: `crates/contracts-common` (tiny shared primitives only), per-service `crates/svc-*-contract` crates (each service’s versioned wire DTOs, events, and capability tokens), `crates/proofs` (Kani harnesses), `crates/gateway` (public edge/BFF serving `ui/` via Cloudflare Workers Static Assets, validating auth/rate limits, propagating W3C `traceparent`), and bounded-context service Workers (`crates/svc-auth` when auth is selected, plus `crates/svc-<domain>`), each built with `workers-rs` (`worker` crate, `worker-build`, its own `wrangler.toml`, `wasm32-unknown-unknown`) organized into `domain/application/adapters/infra` modules with runtime-agnostic service logic + `MemoryStore` tests. Share code strictly via workspace crates (never `#[path = ...]` outside a crate). Communicate synchronously via Cloudflare Service Bindings and asynchronously via Cloudflare Queues with idempotent consumers; use Cloudflare KV (TTL) for sessions/cache and Durable Objects for atomic single-use tokens and rate limits. Use only Workers-native async I/O and bindings, never native OS TCP pools, external database/cache servers, or container runtimes. Build `ui/` with React, Vite, TypeScript, Tailwind CSS, shadcn/ui, and pnpm using modular `ui/src/{pages,components,lib}` files. Commit `Cargo.lock` and the frontend lockfile; expose documented dev, test, and production build commands. Write a concise root `AGENTS.md` (~50–80 lines) with the crate/service ownership map, non-negotiable invariants (zero-dep contract crates, capability-token gating, DB-per-service isolation, proof-scope rules), feature change order (`svc-*-contract` -> `proofs` -> `svc-*` -> `gateway` -> `ui`), and copy-paste verification commands.'
          : 'Use a flat Cargo workspace (`members = ["crates/*"]`) structured as Rust microservices: `crates/contracts-common` (tiny shared primitives only), per-service `crates/svc-*-contract` crates (each service’s versioned wire DTOs, events, and capability tokens), `crates/proofs` (Kani harnesses), `crates/gateway` (public Axum edge/BFF serving `ui/`, validating auth/rate limits, propagating W3C `traceparent`), and bounded-context services (`crates/svc-auth` when auth is selected, plus `crates/svc-<domain>`), each built with Axum + Tokio + SQLx (`domain/application/adapters/infra` + `MemoryStore` tests). Share code strictly via workspace crates (never `#[path = ...]` outside a crate). Communicate synchronously over typed internal HTTP/gRPC and asynchronously via NATS JetStream with a transactional outbox and idempotent consumers. Build `ui/` with React, Vite, TypeScript, Tailwind CSS, shadcn/ui, and pnpm using modular `ui/src/{pages,components,lib}` files. Commit `Cargo.lock` and the frontend lockfile; expose documented dev, test, and production build commands. Write a concise root `AGENTS.md` (~50–80 lines) with the crate/service ownership map, non-negotiable invariants (zero-dep contract crates, capability-token gating, DB-per-service isolation, proof-scope rules), feature change order (`svc-*-contract` -> `proofs` -> `svc-*` -> `gateway` -> `ui`), and copy-paste verification commands.')
        : (target === 'workers'
          ? 'Use a flat Cargo workspace (`members = ["crates/*"]`) with `crates/core`, `crates/proofs`, `crates/app` (runtime-agnostic application services, `AuthStore`/`TokenStore`/`AtomicGuard` traits, and `MemoryStore` for instant native `cargo test -p app-core -p app`), and `crates/api` (thin `workers-rs` adapter: `worker` crate, `worker-build`, Wrangler on `wasm32-unknown-unknown`), serving `ui/` (React, Vite, TypeScript, Tailwind CSS, shadcn/ui, pnpm, modular `ui/src/{pages,components,lib}`) via Cloudflare Workers Static Assets. Share code strictly via workspace crates (never `#[path = ...]` outside a crate). Use Cloudflare KV (with TTL) for sessions/cache and Durable Objects for atomic single-use tokens and rate limits; use only Workers-native async I/O and bindings, never native OS TCP pools, external database/cache servers, or container runtimes. Commit `Cargo.lock` and the frontend lockfile; expose documented dev, test, and production build commands. Write a concise root `AGENTS.md` (~50–80 lines) with the crate ownership map, non-negotiable invariants (zero-dep `app-core`, capability-token gating, proof-scope rules, DB `CHECK` parity), feature change order (`core` -> `proofs` -> `app` -> `api` -> `ui`), and copy-paste verification commands.'
          : 'Use a flat Cargo workspace (`members = ["crates/*"]`) with `crates/core`, `crates/proofs`, `crates/app` (runtime-agnostic application services, `AuthStore`/`TokenStore`/`AtomicGuard` traits, and `MemoryStore` for fast `cargo test -p app-core -p app`), and `crates/api` (thin Axum + Tokio + SQLx adapter in `crates/api/src/{domain,application,adapters,infra}` with `lib.rs` and `main.rs`), alongside `ui/` (React, Vite, TypeScript, Tailwind CSS, shadcn/ui, pnpm, modular `ui/src/{pages,components,lib}`). Share code strictly via workspace crates (never `#[path = ...]` outside a crate). Commit `Cargo.lock` and the frontend lockfile; expose documented dev, test, and production build commands. Write a concise root `AGENTS.md` (~50–80 lines) with the crate ownership map, non-negotiable invariants (zero-dep `app-core`, capability-token gating, proof-scope rules, DB `CHECK` parity), feature change order (`core` -> `proofs` -> `app` -> `api` -> `ui`), and copy-paste verification commands.'))
      : 'Use TypeScript, React, TanStack Start with Vite, and pnpm. Build the interface with Tailwind CSS and shadcn/ui. Use mutually compatible stable versions and commit the lockfile. Keep modules cohesive and expose documented development and production build commands.' +
        (resolved.active.has('monorepo') ? '' : ' Start with one application package; organize source by feature.'),
    config.backend === 'rust'
      ? (resolved.active.has('monorepo') ? ['baseline', 'deployment', 'monorepo'] : ['baseline', 'deployment'])
      : (resolved.active.has('monorepo') ? ['baseline', 'monorepo'] : ['baseline']));
  for (const module of modules) {
    if (!resolved.active.has(module.id)) continue;
    const template = templates[module.id];
    const attribution = blockSources(module.id, resolved);
    if (['database', 'docker', 'auth', 'email'].includes(module.id)) attribution.push('deployment');
    if (module.id === 'docker') {
      if (resolved.active.has('database')) attribution.push('database');
      if (resolved.active.has('redis')) attribution.push('redis');
    }
    if ((module.id === 'chromium' && resolved.active.has('tailnet')) ||
        (module.id === 'google' && resolved.active.has('chromium'))) {
      attribution.push(module.id === 'google' ? 'chromium' : 'tailnet');
    }
    if (['wrapup', 'worktrees', 'demo'].includes(module.id) && config.workflow.tracker !== 'none') attribution.push('tracking');
    if (module.id === 'verification' && resolved.active.has('kani')) attribution.push('kani');
    if (module.id === 'verification' && resolved.active.has('auth')) attribution.push('auth');
    if (module.id === 'wrapup' && resolved.active.has('git')) attribution.push('git');
    add(module.id, template.section, '### ' + template.title + '\n\n' + template.render({ config, resolved }), attribution);
  }
  add('deployment', 'Infrastructure', '### Deployment target\n\n' + (
    config.backend === 'rust'
      ? (target === 'workers'
        ? (micro
          ? 'Target Cloudflare Workers as a multi-Worker fleet (`gateway` + `svc-*` each with its own `wrangler.toml`), using multi-Worker Wrangler local dev and separate staging/production environments, Service Bindings, Queues, D1, KV, and Durable Objects. Store secrets via Wrangler secrets and ignored `.dev.vars` files. Document build, preview, binding setup, and independent deploy commands.'
          : 'Target Cloudflare Workers with Wrangler local dev and separate staging/production environments and bindings (D1, KV, Durable Objects). Store secrets via Wrangler secrets and ignored `.dev.vars` files. Document build, preview, binding setup, and deploy commands.')
        : target === 'vps'
          ? 'Target a ' + (config.deployment.vpsProvider === 'hetzner' ? 'Hetzner' : 'generic') +
            ' VPS with Docker Compose, a reverse proxy with HTTPS, health checks, persistent volumes where needed, and secrets outside the image. Document server prerequisites, deploy, restart, logs, storage backups, and rollback to the previous image. Use [server-address] until supplied.'
          : (micro
            ? 'Deliver locally runnable Rust microservices (`crates/gateway` and `crates/svc-*`) and React (`ui/`). Document per-service `cargo run -p <service>`, `pnpm --dir ui install`, `pnpm --dir ui dev`, `cargo build --release`, and the frontend production build. Document setup for selected services. No production hosting target is selected.'
            : 'Deliver a locally runnable Rust (`crates/api`) and React (`ui/`) application. Document `cargo run -p api`, `pnpm --dir ui install`, `pnpm --dir ui dev`, `cargo build --release`, and the frontend production build. Document setup for selected services. No production hosting target is selected.'))
      : (target === 'workers'
        ? 'Target Cloudflare Workers. Use the Cloudflare Vite plugin and Wrangler, with a compatible date and the required Node.js compatibility flag. Use Wrangler local development and environment-specific bindings. Keep staging and production separate. Store secrets using Wrangler secrets and ignored local .dev.vars files. Document build, preview, binding setup, and deployment commands. Do not combine the Workers adapter with a Node.js deployment adapter.'
        : target === 'vps'
          ? 'Target a ' + (config.deployment.vpsProvider === 'hetzner' ? 'Hetzner' : 'generic') +
            ' VPS using Docker Compose. Build TanStack Start for Node.js using its supported Nitro adapter. Configure a reverse proxy with HTTPS, application health checks, persistent service volumes where needed, and environment secrets outside the image. Document server prerequisites, deployment, restart, logs, backups for selected storage, and rollback to the previous image. Use [server-address] until supplied.'
          : 'Deliver a locally runnable Node.js application. Document pnpm install, pnpm dev, the production build, and the supported Node.js start command using TanStack Start’s Nitro deployment adapter. Document setup for selected services. No production hosting target is selected.')
  ), ['deployment']);
  if (resolved.dns) add('dns', 'Infrastructure',
    '### Domain and DNS\n\nUse Cloudflare DNS for ' + valueOr(config.deployment.domain, '<project-domain>') +
    (target === 'workers'
      ? '. Configure the Worker custom domain and document the matching application URL and OAuth callbacks when authentication is selected.'
      : target === 'vps'
        ? '. Point the required records to [server-address], configure HTTPS with the VPS reverse proxy, and document the proxy and TLS settings.'
        : '. Document domain and zone setup. Leave application DNS record targets as placeholders until a hosting target is chosen; defer live application routing and HTTPS configuration until then.') +
    ' Inspect existing DNS records and preserve unrelated records.', ['dns', 'deployment']);

  add('ui', 'UI / UX', paragraphs(
    '### Interface direction',
    'Use a ' + config.ui.style + ' visual style with ' +
      (config.ui.navigation === 'sidebar' ? 'sidebar navigation' : 'top navigation') +
      '. Set the default theme to ' + (config.ui.theme === 'system' ? 'follow the system preference' : config.ui.theme) +
      ' and use a ' + config.ui.color + ' primary palette.',
    config.ui.themeSwitcher
      ? 'Include a runtime `System` / `Light` / `Dark` theme switcher in **Account Settings → Preferences** (3-card visual preview picker showing split System, Light, and Dark panes) and a compact quick-access toggle where appropriate (such as the account popover menu or unauthenticated shell). Persist the choice in `localStorage`, apply `class="dark"` and `document.documentElement.style.colorScheme` on first paint before hydration to avoid flash, and sync live with `prefers-color-scheme` and cross-tab `storage` events.'
      : '',
    config.ui.style === 'minimal'
      ? 'Keep the design barebones, clear, and functional. Prioritize the core task over decorative elements.'
      : 'Use consistent typography, spacing, and restrained visual hierarchy. Polish the core screens without introducing unrelated features.',
    'Use responsive layouts, visible keyboard focus, labeled controls, accessible contrast, and clear loading, empty, error, and success states.',
    field('Core screens', config.product.screens),
    field('Additional interface requirements', config.ui.notes),
  ), config.product.screens.trim() ? ['ui', 'product'] : ['ui']);

  if (config.workflow.tracker !== 'none') add('tracking', 'Working rules', paragraphs(
    '### Work tracking',
    config.workflow.tracker === 'markdown'
      ? 'Track work in local Markdown files under tasks/, with a stable identifier, title, status, requirements, acceptance criteria, and progress notes. Read the matching task before substantive work. Update the same file at planning, implementation, blocker, verification, and review milestones. Awaiting review is not Done.'
      : 'Use ' + (config.workflow.tracker === 'jira' ? 'Jira' : 'Linear') +
        '. Read the supplied ticket or search for a matching issue before substantive planning or implementation. Before creating an issue, show the project, type, title, and description, ask for acknowledgement, and wait. Preserve default priority and assignment. Update the same issue at planning, implementation, blocker, verification, and review milestones; awaiting review is not Done. Report access blockers and obtain an explicit exception before substituting another tracking system.',
  ), ['tracking']);
  if (config.workflow.pr !== 'none') add('pr', 'Working rules', paragraphs(
    '### Pull requests',
    'Use ' + (config.workflow.pr === 'gh' ? 'GitHub CLI (gh)' : 'Cursor Origin (origin)') +
      ' for pull requests, reviews, and checks; inspect installed command help. Find the existing branch PR before creating a draft. Use a body file for multiline descriptions.',
    config.workflow.pr === 'origin'
      ? 'After further pushes, run origin pr refresh and verify that the review snapshot matches the current head revision.'
      : 'After further pushes, verify that the PR references the current head revision and inspect its required checks.',
    config.workflow.tracker !== 'none' ? 'Link the verified pull request from ' + trackerName(config) + '.' : '',
    'Merge and deployment require explicit authorization, including the selected wrap-up authorization if applicable.',
  ), config.workflow.tracker !== 'none' ? ['pr', 'tracking'] : ['pr']);
  if (config.workflow.questions !== 'none') add('questions', 'Working rules',
    '### Agent questions\n\nUse the native agent question tool when user input is needed; use chat if it is unavailable.' +
    ' Wait for an answer before continuing dependent work; continue independent work where possible.', ['questions']);

  const selectedSkills = skillIds.filter((id) => config.skills.selected.includes(id));
  const hasEngineeringSkills = selectedSkills.some((id) => skills[id].scope === 'engineering');
  if (selectedSkills.length) add('skills', 'Working rules', paragraphs(
    '### Agent skills',
    hasEngineeringSkills
      ? 'Before starting a matching area of work, read and follow the `SKILL.md` for each selected skill that applies. Look in the project’s `.agents/skills/` or the agent’s installed skills.'
      : 'Before UI work, read and follow the `SKILL.md` for each selected skill that matches the task. Look in the project’s `.agents/skills/` or the agent’s installed skills. Skip these skills for non-UI work.',
    selectedSkills.map((id) => {
      const { publisher, usage } = skills[id];
      const reactRules = id === 'vercel-composition-patterns' || id === 'vercel-react-best-practices'
        ? ' Read the applicable linked files under `rules/`.' : '';
      return `- [${id}](${skillUrl(id)}) by ${publisher} — ${usage}.${reactRules}`;
    }).join('\n'),
    config.skills.install ? paragraphs(
      'If a matching skill is missing, run its command from the project root and select your coding agent when prompted.',
      ['```sh', ...selectedSkills.map((id) => `npx skills add https://github.com/${skills[id].repository} --skill ${id}`), '```'].join('\n'),
    ) : '',
    field('Skill usage note', config.skills.note),
  ), ['skills']);

  const ordered = sections.flatMap((section) => blocks.filter((block) => block.section === section));
  const markdown = '# ' + literal(title) + '\n\n' + sections.flatMap((section) => {
    const content = ordered.filter((block) => block.section === section);
    return content.length ? ['## ' + section + '\n\n' + content.map((block) => block.markdown).join('\n\n')] : [];
  }).join('\n\n') + '\n';
  return { title, blocks: ordered, markdown, resolved };
}
