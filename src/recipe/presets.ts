import { defaultRecipe, emptyRecipe, type RecipeConfig } from './config';
import { uiSkillIds } from './skills';

export const presets = [
  {
    id: 'web', label: 'Web app',
    description: 'A local app with sign-in, Postgres storage, and Redis caching.',
    notes: 'The default recipe includes password, email code, and Google sign-in, plus worktrees, browser checks, and a review workflow.',
    detail: 'Postgres · Redis · Cloudflare DNS', color: '#137a6d',
  },
  {
    id: 'workers', label: 'Cloudflare app',
    description: 'A Worker serves the app, stores data in D1, and sends sign-in codes.',
    notes: 'The TypeScript app uses Cloudflare Email Service for email codes and also supports Google sign-in. Wrangler runs the stack locally.',
    detail: 'Workers · D1 · Email + Google', color: '#ae6627',
  },
  {
    id: 'vps', label: 'VPS app',
    description: 'Docker Compose runs the app and its database on one Hetzner server.',
    notes: 'Cloudflare DNS points the domain at the VPS. An HTTPS reverse proxy routes requests to the Node.js app, and Postgres keeps data on a persistent volume.',
    detail: 'Hetzner · Docker · Cloudflare DNS', color: '#6654aa',
  },
  {
    id: 'lean', label: 'Lean prototype',
    description: 'A local edit-and-check loop for trying an idea.',
    notes: 'Start with Git, scoped agent tasks, cleanup, and verification. Choose hosting and storage when the prototype needs them.',
    detail: 'Local · Git · Quality checks', color: '#4e7395',
  },
  {
    id: 'kani-vps', label: 'Kani VPS',
    description: 'A React UI calls an Axum API backed by a Kani-checked Rust core.',
    notes: 'Kani proofs exercise the core’s authorization rules and state transitions. The API runs on Hetzner with Postgres for records and Redis for short-lived state.',
    detail: 'Rust · Axum · Kani · Postgres', color: '#9c4328',
  },
  {
    id: 'kani-cf', label: 'Kani Cloudflare',
    description: 'A workers-rs adapter runs the verified Rust core at the edge.',
    notes: 'The Worker serves the React UI and uses D1 for records, KV for sessions, and Durable Objects for atomic operations. Kani checks the core during development and CI.',
    detail: 'Rust · workers-rs · Kani · D1', color: '#b55d1c',
  },
  {
    id: 'kani-vps-services', label: 'Kani VPS Services',
    description: 'Each Axum service owns its Rust contract core and its Postgres data.',
    notes: 'Auth and Billing illustrate two service boundaries. Each contract crate defines that service’s rules and capabilities. Kani checks those rules and the shared primitives in contracts-common. The gateway uses HTTP or gRPC, and NATS JetStream carries events between services.',
    detail: 'Rust · Microservices · Kani · NATS', color: '#7c3aed',
  },
  {
    id: 'kani-cf-services', label: 'Kani CF Services',
    description: 'Each private Worker owns its Rust contract core and its D1 database.',
    notes: 'Auth and Billing are example Workers. Each owns a contract crate for its rules and capabilities. Kani checks both crates and their shared primitives. Service Bindings carry gateway calls, and Cloudflare Queues carry events.',
    detail: 'Rust · CF Fleet · Kani · Queues', color: '#c2410c',
  },
] as const;
export type PresetId = typeof presets[number]['id'];

export function createPreset(id: PresetId): RecipeConfig {
  const config = id === 'lean' ? emptyRecipe() : defaultRecipe();
  if (id === 'workers' || id === 'vps') {
    config.selected = config.selected.filter((module) => !['password', 'redis', 'tailnet', 'demo', 'wrapup'].includes(module));
  }
  if (id === 'lean') {
    config.skills.selected = [...uiSkillIds];
    config.selected = ['git', 'subagents', 'cleanup', 'verification'];
    config.workflow.questions = 'native';
  }
  if (id === 'workers') {
    config.selected = config.selected.filter((module) => module !== 'docker');
    config.emailProvider = 'cloudflare_email_service';
    config.deployment.target = 'workers';
    config.deployment.cloudflareDns = true;
  }
  if (id === 'vps') {
    config.deployment.target = 'vps';
    config.deployment.cloudflareDns = true;
  }
  if (id === 'kani-vps' || id === 'kani-vps-services') {
    const micro = id === 'kani-vps-services';
    config.backend = 'rust';
    config.rustArchitecture = micro ? 'microservices' : 'monolith';
    config.deployment.target = 'vps';
    config.deployment.vpsProvider = 'hetzner';
    config.deployment.cloudflareDns = true;
    config.selected = ['database', 'redis', 'emailCode', 'kani', 'docker', 'git', 'worktrees', 'runtime', 'subagents', 'cleanup', 'verification'];
    config.skills.selected = [
      ...uiSkillIds,
      'better-auth-protocols', 'kani-verified-rust', 'rust-clean-api',
      ...(micro ? ['rust-microservices' as const] : []),
      'rust-native-auth', 'agent-repo-hygiene',
    ];
  }
  if (id === 'kani-cf' || id === 'kani-cf-services') {
    const micro = id === 'kani-cf-services';
    config.backend = 'rust';
    config.rustArchitecture = micro ? 'microservices' : 'monolith';
    config.emailProvider = 'cloudflare_email_service';
    config.deployment.target = 'workers';
    config.deployment.cloudflareDns = true;
    config.selected = ['database', 'emailCode', 'kani', 'git', 'worktrees', 'runtime', 'subagents', 'cleanup', 'verification'];
    config.skills.selected = [
      ...uiSkillIds,
      'better-auth-protocols', 'kani-verified-rust', 'rust-cloudflare-workers',
      ...(micro ? ['rust-microservices' as const] : []),
      'rust-native-auth', 'agent-repo-hygiene',
    ];
  }
  return config;
}

export function applyPreset(current: RecipeConfig, id: PresetId): RecipeConfig {
  const preset = createPreset(id);
  return {
    ...preset,
    product: { ...current.product },
    emailFrom: current.emailFrom,
    deployment: { ...preset.deployment, domain: current.deployment.domain },
    ui: { ...preset.ui, notes: current.ui.notes },
    workflow: { ...preset.workflow, remote: current.workflow.remote },
    skills: { ...preset.skills, note: current.skills.note },
  };
}

export function matchingPreset(config: RecipeConfig): PresetId | undefined {
  const signature = (recipe: RecipeConfig) => JSON.stringify([
    recipe.backend,
    recipe.backend === 'rust' ? recipe.rustArchitecture : 'monolith',
    recipe.authFlowMode,
    recipe.selected.includes('google') ? recipe.googleAutoLink : true,
    recipe.deployment.target === 'workers' ? recipe.emailProvider : 'resend',
    [...recipe.selected].sort(),
    recipe.deployment.target, recipe.deployment.vpsProvider, recipe.deployment.cloudflareDns,
    recipe.ui.style, recipe.ui.navigation, recipe.ui.theme, recipe.ui.themeSwitcher, recipe.ui.color,
    recipe.workflow.tracker, recipe.workflow.pr, recipe.workflow.questions,
    [...recipe.skills.selected].sort(), recipe.skills.install,
  ]);
  return presets.find(({ id }) => {
    return signature(config) === signature(createPreset(id));
  })?.id;
}
