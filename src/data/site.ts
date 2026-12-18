export const site = {
  name: 'Intelligence',
  tagline: 'Draw a workflow. Run it with AI agents.',
  description:
    'Turn an Excalidraw diagram into a validated, versioned workflow and run it with AI agents, budgets and human approvals.',
  url: 'https://subq.dev',
  email: 'contact@ravexcode.com',
};

export const marketingNav = [
  { label: 'Product', href: '/#product' },
  { label: 'Runs', href: '/#runs' },
  { label: 'Roadmap', href: '/#roadmap' },
  { label: 'Pricing', href: '/product/pricing' },
  { label: 'About', href: '/product/about' },
];

export const footerNav = [
  {
    title: 'Product',
    links: [
      { label: 'Overview', href: '/#product' },
      { label: 'Roadmap', href: '/#roadmap' },
      { label: 'Pricing', href: '/product/pricing' },
      { label: 'MCP Docs', href: '/product/mcp' },
      { label: 'About', href: '/product/about' },
    ],
  },
  {
    title: 'Workspace',
    links: [
      { label: 'Dashboard', href: '/dashboard' },
      { label: 'Workflows', href: '/dashboard/workflows' },
      { label: 'Agents', href: '/dashboard/agents' },
      { label: 'Kanban', href: '/dashboard/kanban' },
    ],
  },
  {
    title: 'Account',
    links: [
      { label: 'Sign in', href: '/auth/signin' },
      { label: 'Sign up', href: '/auth/signup' },
      { label: 'Profiles', href: '/user/profiles' },
      { label: 'Settings', href: '/user/settings' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Terms of Service', href: '/legal/terms' },
      { label: 'Privacy Policy', href: '/legal/privacy' },
      { label: 'Security', href: '/legal/privacy#security' },
    ],
  },
];

export type Feature = {
  id: string;
  title: string;
  description: string;
  icon: string;
  href: string;
  meta?: string;
  span?: 'wide' | 'tall' | 'normal';
};

export const appSections: Feature[] = [
  {
    id: 'workflows',
    title: 'Workflows',
    description: 'Draw in Excalidraw, publish a validated graph and run it.',
    icon: 'workflow',
    href: '/dashboard/workflows',
  },
  {
    id: 'runs',
    title: 'Runs',
    description: 'Live step status, tokens, cost and retries for every execution.',
    icon: 'play',
    href: '/dashboard/runs',
  },
  {
    id: 'agents',
    title: 'Agents',
    description: 'Version, test and compare agents in the playground.',
    icon: 'bot',
    href: '/dashboard/agents',
  },
  {
    id: 'kanban',
    title: 'Kanban',
    description: 'Shared boards for people and agents, linked to issues and PRs.',
    icon: 'columns',
    href: '/dashboard/kanban',
  },
  {
    id: 'repositories',
    title: 'Repositories',
    description: 'GitHub App connections, branches, commits and pull requests.',
    icon: 'branch',
    href: '/dashboard/repositories',
  },
  {
    id: 'erd',
    title: 'Database ERD',
    description: 'Visual schema editor with migrations and Prisma import.',
    icon: 'database',
    href: '/dashboard/erd',
  },
  {
    id: 'approvals',
    title: 'Approvals',
    description: 'Human-in-the-loop checkpoints waiting on your team.',
    icon: 'circle-check',
    href: '/dashboard/approvals',
  },
  {
    id: 'usage',
    title: 'Usage & billing',
    description: 'Spend by project, agent and model with budget alerts.',
    icon: 'chart',
    href: '/dashboard/usage',
  },
];

// Workspace entities are supplied by the backend. Keep these collections empty
// until the corresponding API endpoints are connected; never seed demo records.
export const monthlyActivity: { month: string; commits: number; issues: number; cost: number }[] = [];
export const recentRuns: { id: string; workflow: string; status: string; duration: string; cost: string; steps: string }[] = [];
export const agents: { name: string; model: string; role: string; status: string; runs: number }[] = [];
export const profiles: { name: string; handle: string; role: string; team: string; email: string; status: string; location: string }[] = [];

export const pricing = [
  {
    name: 'Free',
    price: 0,
    yearly: 0,
    blurb: 'For solo builders exploring agentic workflows.',
    cta: 'Get started',
    featured: false,
    features: ['2 workspaces', '3 projects per workspace', '500 runs / month', 'Community support', 'Basic agent models', '7-day run history'],
  },
  {
    name: 'Standard',
    price: 19,
    yearly: 15,
    blurb: 'For small teams shipping with agents every day.',
    cta: 'Start free trial',
    featured: true,
    features: ['Unlimited projects', '10,000 runs / month', 'Priority execution', 'GitHub App integration', 'Kanban & approvals', '90-day run history', 'Email support'],
  },
  {
    name: 'Scale',
    price: 49,
    yearly: 39,
    blurb: 'For companies running agents in production.',
    cta: 'Talk to sales',
    featured: false,
    features: ['Unlimited runs', 'Dedicated sandboxes', 'SSO & audit log', 'Custom budgets & alerts', 'BYOK or credits', 'Priority support', 'Unlimited history'],
  },
];

// Landing page facts. Keep them in step with ../backend and FEATURES.md.

// backend/src/providers/catalog.ts
export const llmProviders = ['OpenCode', 'SubQ Savant', 'Anthropic', 'OpenAI', 'Gemini', 'OpenRouter', 'OpenAI Compatible'];

// backend/src/workflow/types.ts
export const nodeTypes = [
  { type: 'trigger', icon: 'zap' },
  { type: 'agent', icon: 'bot' },
  { type: 'condition', icon: 'branch' },
  { type: 'http', icon: 'globe' },
  { type: 'human_approval', icon: 'circle-check' },
  { type: 'output', icon: 'arrow-up-right' },
];

// backend/src/engine/limits.ts
export const runLimits = [
  { label: 'Steps per run', value: 'Up to 50' },
  { label: 'Attempts per step', value: 'Up to 3' },
  { label: 'Agent step timeout', value: '10 minutes' },
  { label: 'HTTP step timeout', value: '30 seconds' },
];

// FEATURES.md and backend/ROADMAP.md
export const releaseStages = [
  {
    title: 'Built in the backend',
    tone: 'done',
    items: [
      { title: 'Workflow compiler', text: 'Excalidraw scenes to validated graphs, with immutable versions.' },
      { title: 'Durable runs', text: 'Retries, timeouts, cancellation, live events and resume after a restart.' },
      { title: 'Approvals and budgets', text: 'Human decisions and a spending limit for each run.' },
      { title: 'Provider keys', text: 'Your own credentials, encrypted and scoped to your user.' },
    ],
  },
  {
    title: 'In progress',
    tone: 'wait',
    items: [{ title: 'Workspace interface', text: 'The canvas, run view and approval inbox, connected to the API.' }],
  },
  {
    title: 'Planned',
    tone: 'idle',
    items: [
      { title: 'Agent versions', text: 'Tool permissions, saved test cases and side-by-side comparison.' },
      { title: 'GitHub and Kanban', text: 'Selected repositories, issues and boards shared by people and agents.' },
      { title: 'Planner and Coder', text: 'From an issue to an approved plan, then to a pull request a person merges.' },
      { title: 'Database ERD', text: 'Visual schema changes with a SQL preview and approved migrations.' },
    ],
  },
];
