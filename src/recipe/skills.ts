export const uiSkillIds = [
  'frontend-design', 'vercel-composition-patterns', 'vercel-react-best-practices',
  'writing-guidelines', 'web-design-guidelines', 'saas-ui-flows',
] as const;

export const engineeringSkillIds = [
  'better-auth-protocols', 'kani-verified-rust', 'rust-clean-api', 'rust-cloudflare-workers',
  'rust-microservices', 'rust-native-auth', 'agent-repo-hygiene',
] as const;

export const skillIds = [...uiSkillIds, ...engineeringSkillIds] as const;
export type SkillId = typeof skillIds[number];

export const skills: Record<SkillId, { publisher: string; repository: string; usage: string; scope: 'ui' | 'engineering' }> = {
  'frontend-design': { publisher: 'Anthropic', repository: 'anthropics/skills', usage: 'New screens and visual redesigns', scope: 'ui' },
  'vercel-composition-patterns': { publisher: 'Vercel Labs', repository: 'vercel-labs/agent-skills', usage: 'Component APIs, boolean props, and compound components', scope: 'ui' },
  'vercel-react-best-practices': { publisher: 'Vercel Labs', repository: 'vercel-labs/agent-skills', usage: 'React and Next.js performance', scope: 'ui' },
  'writing-guidelines': { publisher: 'Vercel Labs', repository: 'vercel-labs/agent-skills', usage: 'Interface copy', scope: 'ui' },
  'web-design-guidelines': { publisher: 'Vercel Labs', repository: 'vercel-labs/agent-skills', usage: 'Explicit UI, accessibility, or UX reviews', scope: 'ui' },
  'saas-ui-flows': { publisher: 'Contractor', repository: 'sssemil/contractor', usage: 'Login/signup panels, user/org pill placement, workspace switcher, and account/org settings modals', scope: 'ui' },
  'better-auth-protocols': { publisher: 'Contractor', repository: 'sssemil/contractor', usage: 'Language-agnostic /api/auth/* wire protocol, 5-table schema, OTP/OAuth/reset flows, rate limits, and fail-closed email delivery', scope: 'engineering' },
  'kani-verified-rust': { publisher: 'Contractor', repository: 'sssemil/contractor', usage: 'Flat Rust workspace, zero-dep core/contracts, unforgeable capability tokens, symbolic Kani proofs, and CI proof-scope checks', scope: 'engineering' },
  'rust-clean-api': { publisher: 'Contractor', repository: 'sssemil/contractor', usage: 'Axum clean architecture, SQLx offline migrations, Redis Lua scripts, and VPS Docker Compose', scope: 'engineering' },
  'rust-cloudflare-workers': { publisher: 'Contractor', repository: 'sssemil/contractor', usage: 'workers-rs, D1 byte-length CHECKs, KV session cache, Durable Object atomic guards, and Static Assets', scope: 'engineering' },
  'rust-microservices': { publisher: 'Contractor', repository: 'sssemil/contractor', usage: 'Shared contracts, gateway BFF, DB-per-service isolation, traceparent, and async queues/events', scope: 'engineering' },
  'rust-native-auth': { publisher: 'Contractor', repository: 'sssemil/contractor', usage: 'Modular Rust auth with AuthStore/TokenStore traits, MemoryStore tests, and typed AuthSession extractors', scope: 'engineering' },
  'agent-repo-hygiene': { publisher: 'Contractor', repository: 'sssemil/contractor', usage: 'Concise root AGENTS.md, local task tracking, port/worktree isolation, and pre-delivery cleanup', scope: 'engineering' },
};

export function skillUrl(id: SkillId) {
  return `https://skills.sh/${skills[id].repository}/${id}`;
}
