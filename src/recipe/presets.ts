import { defaultRecipe, emptyRecipe, type RecipeConfig } from './config';
import { uiSkillIds } from './skills';

export const presets = [
  { id: 'web', label: 'Web app', description: 'A full app setup with login, storage, and review tools.', detail: 'Postgres · Redis · Cloudflare DNS', color: '#137a6d' },
  { id: 'workers', label: 'Cloudflare app', description: 'The same foundations, built for Workers.', detail: 'Workers · D1 · Email + Google', color: '#ae6627' },
  { id: 'vps', label: 'VPS app', description: 'Own the stack on a Hetzner server.', detail: 'Hetzner · Docker · Cloudflare DNS', color: '#6654aa' },
  { id: 'lean', label: 'Lean prototype', description: 'A light starting point to test an idea.', detail: 'Local · Git · Quality checks', color: '#4e7395' },
  { id: 'kani-vps', label: 'Kani VPS', description: 'Kani-verified Rust API and React UI on a Hetzner server.', detail: 'Rust · Axum · Kani · Postgres', color: '#9c4328' },
  { id: 'kani-cf', label: 'Kani Cloudflare', description: 'Kani-verified Rust core running on Cloudflare Workers.', detail: 'Rust · workers-rs · Kani · D1', color: '#b55d1c' },
  { id: 'kani-vps-services', label: 'Kani VPS Services', description: 'Kani-verified Rust microservices with gateway, owned DBs, and NATS.', detail: 'Rust · Microservices · Kani · NATS', color: '#7c3aed' },
  { id: 'kani-cf-services', label: 'Kani CF Services', description: 'Kani-verified Workers fleet with Service Bindings, Queues, and D1.', detail: 'Rust · CF Fleet · Kani · Queues', color: '#c2410c' },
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
