import { describe, expect, it } from 'vitest';
import { buildContract, sections } from './contract';
import { defaultRecipe, emptyRecipe, exportReady, filename, MAX_RECIPE_BYTES, moduleIds, parseRecipe } from './config';
import { moduleById, modules, sources } from './catalog';
import { resolveRecipe } from './resolve';
import { createPreset } from './presets';
import { kaniCfFixture, kaniCfServicesFixture, kaniVpsFixture, kaniVpsServicesFixture, minimalFixture, vpsFixture, workersFixture } from './fixtures';

describe('recipe resolution', () => {
  it('supports a fully empty recipe independently of the recommended defaults', () => {
    const config = emptyRecipe();
    expect(resolveRecipe(config).active.size).toBe(0);
    const output = buildContract(config).markdown;
    expect(output).not.toMatch(/Better Auth|Postgres|D1|Jira|Linear|worktree|Chromium|ASKTOOL|## Working rules|## Acceptance/);
    expect(exportReady(config)).toBe(false);
    config.product.name = '  ';
    config.product.description = 'Description';
    expect(exportReady(config)).toBe(false);
    config.product.name = 'Project';
    expect(exportReady(config)).toBe(true);
  });

  it('adds transitive auth dependencies and explains their causes', () => {
    const config = minimalFixture();
    config.selected = ['emailCode'];
    const resolved = resolveRecipe(config);
    expect([...resolved.active].sort()).toEqual(['auth', 'database', 'email', 'emailCode']);
    expect(resolved.requiredBy.get('database')).toEqual(new Set(['emailCode', 'auth']));
    const contract = buildContract(config);
    expect(contract.blocks.find((block) => block.id === 'database')?.sources).toEqual(['database', 'auth', 'emailCode', 'deployment']);
    expect(contract.markdown).not.toMatch(/Google login|Email and password/);
  });

  it('removes unused prerequisites but retains explicit and shared ones', () => {
    const config = minimalFixture();
    config.selected = ['database', 'emailCode', 'google'];
    expect(resolveRecipe(config).active.has('email')).toBe(true);
    config.selected = ['database', 'google'];
    expect(resolveRecipe(config).active.has('email')).toBe(false);
    expect(resolveRecipe(config).active.has('auth')).toBe(true);
    config.selected = ['database'];
    expect([...resolveRecipe(config).active]).toEqual(['database']);
    config.selected = [];
    expect(resolveRecipe(config).active.size).toBe(0);
  });

  it('adapts storage and excludes Node-only selections without deleting preferences', () => {
    const config = vpsFixture();
    config.selected.push('docker');
    const before = JSON.stringify(config.selected);
    expect(buildContract(config).markdown).toContain('Postgres');
    config.deployment.target = 'workers';
    const contract = buildContract(config);
    expect(contract.resolved.excluded).toEqual(['redis', 'docker']);
    expect(contract.markdown).toContain('Cloudflare D1');
    expect(contract.markdown).not.toMatch(/Postgres|Redis|Docker|Nitro|Hetzner/);
    expect(JSON.stringify(config.selected)).toBe(before);
    config.deployment.target = 'vps';
    expect(resolveRecipe(config).active.has('redis')).toBe(true);
    expect(resolveRecipe(config).active.has('docker')).toBe(true);
  });

  it('does not preserve derived Docker after leaving the VPS target', () => {
    const config = vpsFixture();
    expect(resolveRecipe(config).requiredBy.get('docker')).toEqual(new Set(['deployment']));
    config.deployment.target = 'local';
    expect(resolveRecipe(config).active.has('docker')).toBe(false);
    expect(resolveRecipe(config).dns).toBe(true);
    expect(config.deployment.cloudflareDns).toBe(true);
    expect(buildContract(config).blocks.find((block) => block.id === 'dns')?.markdown).toContain('Leave application DNS record targets as placeholders');
  });

  it('keeps Google login, Chromium, and tailnet independent, composing selected combinations', () => {
    const config = minimalFixture();
    config.selected = ['google'];
    expect(resolveRecipe(config).active.has('chromium')).toBe(false);
    expect(buildContract(config).markdown).not.toContain('Chromium');
    config.selected.push('chromium');
    expect(buildContract(config).blocks.find((block) => block.id === 'google')?.sources).toContain('chromium');
    expect(resolveRecipe(config).active.has('tailnet')).toBe(false);
    config.selected.push('tailnet');
    expect(buildContract(config).markdown).toContain('expose CDP only through');
    config.selected = ['tailnet'];
    expect(resolveRecipe(config).active.has('chromium')).toBe(false);
    expect(buildContract(config).markdown).not.toContain('CDP');
  });

  it('keeps Git separate from PR tooling and never selects a tracker implicitly', () => {
    const config = minimalFixture();
    config.workflow.pr = 'origin';
    expect(resolveRecipe(config).active.has('git')).toBe(true);
    expect(config.workflow.tracker).toBe('none');
    expect(buildContract(config).markdown).toContain('origin pr refresh');
    expect(buildContract(config).markdown).not.toMatch(/Jira|Linear/);
    config.workflow.pr = 'gh';
    expect(buildContract(config).markdown).toContain('GitHub CLI');
    expect(buildContract(config).markdown).not.toContain('origin pr refresh');
    config.workflow.pr = 'none';
    expect(resolveRecipe(config).active.has('git')).toBe(false);
  });

  it.each(['jira', 'linear', 'markdown'] as const)('only generates the selected %s tracker rules', (tracker) => {
    const config = minimalFixture();
    config.workflow.tracker = tracker;
    config.selected = ['worktrees', 'demo', 'wrapup'];
    const output = buildContract(config).markdown;
    expect(output).toContain({ jira: 'Jira', linear: 'Linear', markdown: 'tasks/' }[tracker]);
    if (tracker !== 'jira') expect(output).not.toContain('Jira');
    if (tracker !== 'linear') expect(output).not.toContain('Linear');
    if (tracker === 'markdown') expect(output).not.toContain('Before creating an issue');
  });

  it('has a complete acyclic dependency catalog and valid source metadata', () => {
    expect(new Set(modules.map((module) => module.id))).toEqual(new Set(moduleIds));
    function visit(id: typeof moduleIds[number], ancestors: string[]) {
      expect(ancestors).not.toContain(id);
      expect(sources[id].label).toBeTruthy();
      moduleById(id).requires.forEach((child) => visit(child, [...ancestors, id]));
    }
    moduleIds.forEach((id) => visit(id, []));
  });
});

describe('contract generation', () => {
  it('includes install commands by default and limits guidance to selected skills', () => {
    const config = defaultRecipe();
    expect(config.skills.selected).toHaveLength(6);
    config.skills.selected = ['vercel-composition-patterns'];
    config.skills.note = 'Follow existing component patterns.';
    const output = () => buildContract(config).blocks.find((block) => block.id === 'skills')?.markdown;
    expect(output()).toContain('[vercel-composition-patterns](https://skills.sh/vercel-labs/agent-skills/vercel-composition-patterns) by Vercel Labs');
    expect(output()).toContain('linked files under `rules/`');
    expect(output()).toContain('npx skills add https://github.com/vercel-labs/agent-skills --skill vercel-composition-patterns');
    expect(output()).not.toContain('frontend-design');
    expect(output()).toContain('Follow existing component patterns');
    config.skills.install = false;
    expect(output()).not.toContain('npx skills add');
    config.skills.selected = [];
    expect(output()).toBeUndefined();
  });

  it.each([minimalFixture, vpsFixture, workersFixture, kaniVpsFixture, kaniCfFixture, kaniVpsServicesFixture, kaniCfServicesFixture])('generates a complete, stable, standalone contract for %s', (fixture) => {
    const config = fixture();
    const contract = buildContract(config);
    expect(contract.markdown).toMatch(/^# Field Notes/);
    expect(contract.markdown).toContain('independent researchers');
    expect(contract.markdown).toContain('Core screens');
    expect(new Set(contract.blocks.map((block) => block.id)).size).toBe(contract.blocks.length);
    expect(contract.markdown).not.toMatch(/\/(?:home|Users)\/|PRIVATE KEY|(?:github_pat_|gh[pousr]_)[A-Za-z0-9]{20,}|re_[A-Za-z0-9]{20,}/);
    expect(contract.blocks.every((block) => block.sources.every((id) => sources[id]))).toBe(true);
    expect(contract.blocks.map((block) => sections.indexOf(block.section))).toEqual(
      contract.blocks.map((block) => sections.indexOf(block.section)).sort((a, b) => a - b),
    );
    expect(buildContract(config)).toEqual(contract);
    expect(buildContract({ ...config, selected: [...config.selected].reverse() }).markdown).toBe(contract.markdown);
    expect(contract.markdown).toMatchSnapshot();
  });

  it('deduplicates shared auth foundations and retains all source selections', () => {
    const contract = buildContract(workersFixture());
    expect(contract.blocks.filter((block) => block.id === 'auth')).toHaveLength(1);
    expect(contract.blocks.find((block) => block.id === 'auth')?.sources).toEqual(['auth', 'password', 'emailCode', 'google', 'deployment']);
    expect(contract.blocks.filter((block) => block.id === 'email')).toHaveLength(1);
  });

  it('escapes entered Markdown/HTML as content and sanitizes export filenames', () => {
    const config = minimalFixture();
    config.product.name = '../../<script> # title';
    config.product.description = '# injected\n<script>alert(1)</script>\n[link](javascript:alert(1))';
    const contract = buildContract(config);
    expect(contract.markdown).toContain('> \\# injected');
    expect(contract.markdown).toContain('\\<script\\>');
    expect(contract.markdown).not.toContain('\n# injected');
    expect(filename(config, 'md')).toBe('script-title-contract.md');
    expect(filename(defaultRecipe(), 'json')).toBe('project-recipe.json');
  });

  it('makes Docker useful without silently adding a database or cache', () => {
    const config = minimalFixture();
    config.selected = ['docker'];
    const contract = buildContract(config);
    expect(contract.markdown).toContain('Compose service for the application');
    expect(contract.markdown).not.toMatch(/Postgres|Redis/);
    config.selected.push('database', 'redis');
    const containers = buildContract(config).blocks.find((block) => block.id === 'docker');
    expect(containers?.sources).toEqual(['docker', 'deployment', 'database', 'redis']);
    expect(containers?.markdown).toContain('Postgres and Redis');
  });

  it('generates Rust clean-architecture and Kani rules for kani-vps without TS auth/ORM references', () => {
    const config = kaniVpsFixture();
    const output = buildContract(config).markdown;
    expect(output).toContain('crates/core');
    expect(output).toContain('crates/proofs');
    expect(output).toContain('crates/app');
    expect(output).toContain('#![forbid(unsafe_code)]');
    expect(output).toContain('crates/api/src/{domain,application,adapters,infra}');
    expect(output).toContain('SQLX_OFFLINE=true');
    expect(output).toContain('redis::aio::ConnectionManager');
    expect(output).toContain('GETDEL');
    expect(output).toContain('AuthStore');
    expect(output).toContain('MemoryStore');
    expect(output).toContain('AuthSession');
    expect(output).toContain('cargo kani -p proofs');
    expect(output).toContain('kani::assume');
    expect(output).toContain('AGENTS.md');
    expect(output).not.toMatch(/Better Auth|Drizzle|dokustatus/);
  });

  it('generates Workers-native Rust and Kani rules for kani-cf without forbidden server tech', () => {
    const config = kaniCfFixture();
    expect(resolveRecipe(config).excluded).toEqual([]);
    expect(resolveRecipe(config).active.has('kani')).toBe(true);
    const output = buildContract(config).markdown;
    expect(output).toContain('crates/core');
    expect(output).toContain('crates/proofs');
    expect(output).toContain('crates/app');
    expect(output).toContain('workers-rs');
    expect(output).toContain('worker-build');
    expect(output).toContain('wasm32-unknown-unknown');
    expect(output).toContain('Cloudflare Workers Static Assets');
    expect(output).toContain('worker::d1');
    expect(output).toContain('Cloudflare KV');
    expect(output).toContain('Durable Objects');
    expect(output).toContain('AuthStore');
    expect(output).toContain('MemoryStore');
    expect(output).toContain('AuthSession');
    expect(output).toContain('cargo kani -p proofs');
    expect(output).toContain('kani::assume');
    expect(output).toContain('AGENTS.md');
    expect(output).not.toMatch(/Better Auth|Drizzle|Postgres|Redis|Docker|Tokio/);
  });

  it('generates microservices contracts for kani-vps-services and kani-cf-services', () => {
    const vpsOut = buildContract(kaniVpsServicesFixture()).markdown;
    expect(vpsOut).toContain('crates/contracts-common');
    expect(vpsOut).toContain('crates/svc-*-contract');
    expect(vpsOut).toContain('crates/proofs');
    expect(vpsOut).toContain('crates/gateway');
    expect(vpsOut).toContain('crates/svc-auth');
    expect(vpsOut).toContain('NATS JetStream');
    expect(vpsOut).toContain('traceparent');
    expect(vpsOut).toContain('cargo kani -p proofs');
    expect(vpsOut).toContain('AGENTS.md');
    expect(vpsOut).not.toMatch(/Better Auth|Drizzle|dokustatus/);

    const cfOut = buildContract(kaniCfServicesFixture()).markdown;
    expect(cfOut).toContain('crates/contracts-common');
    expect(cfOut).toContain('crates/svc-*-contract');
    expect(cfOut).toContain('crates/proofs');
    expect(cfOut).toContain('crates/gateway');
    expect(cfOut).toContain('crates/svc-auth');
    expect(cfOut).toContain('Cloudflare Service Bindings');
    expect(cfOut).toContain('Cloudflare Queues');
    expect(cfOut).toContain('traceparent');
    expect(cfOut).toContain('cargo kani -p proofs');
    expect(cfOut).toContain('AGENTS.md');
    expect(cfOut).not.toMatch(/Better Auth|Drizzle|Postgres|Redis|Docker|Tokio/);
  });

  it('keeps Rust password and Google login flows free of Better Auth and Drizzle', () => {
    for (const target of ['vps', 'workers'] as const) {
      const config = target === 'vps' ? kaniVpsFixture() : kaniCfFixture();
      config.selected = ['database', 'password', 'emailCode', 'google', 'kani', 'verification'];
      const output = buildContract(config).markdown;
      expect(output).not.toMatch(/Better Auth|Drizzle/);
      if (target === 'workers') {
        expect(output).not.toMatch(/Postgres|Redis|Docker|Tokio/);
      }
    }
  });

  it('codifies authFlowMode, display-name rules, onboarding, account shell, and Cloudflare Email Service', () => {
    const cf = kaniCfServicesFixture();
    cf.selected = [...cf.selected, 'google'];
    const unified = buildContract(cf).markdown;
    expect(cf.authFlowMode).toBe('unified_auto_create');
    expect(cf.googleAutoLink).toBe(true);
    expect(cf.emailProvider).toBe('cloudflare_email_service');
    expect(unified).toContain('auth_flow_mode: unified_auto_create');
    expect(unified).toContain('POST /api/auth/complete-onboarding');
    expect(unified).toContain('/terms');
    expect(unified).toContain('/privacy');
    expect(unified).toContain('scope=openid email profile');
    expect(unified).toContain('email_verified === true');
    expect(unified).not.toContain('account_not_linked');
    expect(unified).toContain('GET /api/auth/sessions');
    expect(unified).toContain('DELETE /api/auth/sessions/:id');
    expect(unified).toContain('[[send_email]] name = "EMAIL"');
    expect(unified).toContain('to: ["user@example.com"]');
    expect(unified).toContain('Onboard Domain');
    expect(unified).toContain('Never hardcode generic placeholder display names');

    cf.authFlowMode = 'separate_signin_signup';
    cf.googleAutoLink = false;
    cf.emailProvider = 'resend';
    const separated = buildContract(cf).markdown;
    expect(separated).toContain('auth_flow_mode: separate_signin_signup');
    expect(separated).toContain('account_not_linked');
    expect(separated).toContain('never auto-create accounts on signin');
    expect(separated).toContain('Use Resend for transactional email');
    expect(separated).not.toContain('[[send_email]]');

    const workersPreset = createPreset('workers');
    expect(workersPreset.emailProvider).toBe('cloudflare_email_service');
    const workersOut = buildContract(workersPreset).markdown;
    expect(workersOut).toContain('`wrangler.toml`');
    expect(workersOut).toContain('[[send_email]] name = "EMAIL"');

    const nonWorkers = vpsFixture();
    nonWorkers.emailProvider = 'cloudflare_email_service';
    const vpsOut = buildContract(nonWorkers).markdown;
    expect(vpsOut).toContain('Use Resend for transactional email');
    expect(vpsOut).not.toContain('[[send_email]]');
    expect(vpsOut).toContain('`System` / `Light` / `Dark` theme switcher');
    expect(vpsOut).toContain('Account Settings → Preferences');

    nonWorkers.ui.themeSwitcher = false;
    expect(buildContract(nonWorkers).markdown).not.toContain('`System` / `Light` / `Dark` theme switcher');
  });
});

describe('recipe files', () => {
  it('rejects recipes missing required backend or rustArchitecture fields', () => {
    const missingBackend = { ...emptyRecipe() } as Record<string, unknown>;
    delete missingBackend.backend;
    expect(() => parseRecipe(JSON.stringify(missingBackend))).toThrow();
    const missingArch = { ...emptyRecipe() } as Record<string, unknown>;
    delete missingArch.rustArchitecture;
    expect(() => parseRecipe(JSON.stringify(missingArch))).toThrow();
  });
  it('round-trips explicit settings, including inactive target preferences', () => {
    const config = vpsFixture();
    config.deployment.target = 'workers';
    const raw = JSON.stringify(config);
    expect(parseRecipe(raw)).toEqual(config);
    expect(buildContract(parseRecipe(raw)).markdown).toBe(buildContract(config).markdown);
  });

  it('can reimport maximum-length Unicode fields exported by the builder', () => {
    const config = minimalFixture();
    const content = '界'.repeat(30_000);
    config.product = { name: '研究', description: content, audience: content, requirements: content, exclusions: content, screens: content };
    config.ui.notes = content;
    expect(parseRecipe(JSON.stringify(config))).toEqual(config);
  });

  it.each([
    'not JSON', 'null', '{}',
    JSON.stringify({ ...defaultRecipe(), version: 2 }),
    JSON.stringify({ ...defaultRecipe(), selected: ['unknown'] }),
    JSON.stringify({ ...defaultRecipe(), selected: ['google', 'google'] }),
    JSON.stringify({ ...defaultRecipe(), product: { ...defaultRecipe().product, name: 42 } }),
    JSON.stringify({ ...defaultRecipe(), extra: true }),
    JSON.stringify({ ...defaultRecipe(), ui: { ...defaultRecipe().ui, theme: 'invalid' } }),
    ' '.repeat(MAX_RECIPE_BYTES + 1),
  ])('rejects invalid or unsupported input', (raw) => {
    expect(() => parseRecipe(raw)).toThrow();
  });
});
