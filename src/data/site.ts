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
      { label: 'Runs', href: '/dashboard/runs' },
      { label: 'Approvals', href: '/dashboard/approvals' },
    ],
  },
  {
    title: 'Account',
    links: [
      { label: 'Sign in', href: '/auth/signin' },
      { label: 'Sign up', href: '/auth/signup' },
      { label: 'People', href: '/user/profiles' },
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

export type AppSection = {
  id: string;
  title: string;
  description: string;
  icon: string;
  /** False while the backend has nothing to show for it. */
  ready: boolean;
};

export const appSections: AppSection[] = [
  { id: 'workflows', title: 'Workflows', description: 'Build the steps, publish a version, then run it.', icon: 'workflow', ready: true },
  { id: 'runs', title: 'Runs', description: 'Every execution, with its steps, cost and result.', icon: 'play', ready: true },
  { id: 'approvals', title: 'Approvals', description: 'Runs that stopped to ask a person before they continue.', icon: 'circle-check', ready: true },
  { id: 'usage', title: 'Usage', description: 'Runs, tokens and model cost of the workspace.', icon: 'chart', ready: true },
  { id: 'agents', title: 'Agents', description: 'Saved agents with versions, tool permissions and test cases.', icon: 'bot', ready: true },
  { id: 'kanban', title: 'Kanban board', description: 'Boards shared by people and agents, linked to issues and pull requests.', icon: 'columns', ready: true },
  { id: 'repositories', title: 'Repositories', description: 'GitHub repositories this workspace can read.', icon: 'branch', ready: true },
  { id: 'erd', title: 'Database ERD', description: 'Import a Prisma schema, inspect its tables and relations, and export it again.', icon: 'database', ready: true },
  { id: 'issues', title: 'Issues', description: 'GitHub issues of your repositories, ready to hand to an agent.', icon: 'circle-check', ready: true },
  { id: 'planner', title: 'Planner', description: 'Turn an objective, an issue or a repository into a plan, answer its questions and approve it into cards.', icon: 'list', ready: true },
  { id: 'coder', title: 'Coder', description: 'Hand a card to the Coder: it changes the code in a disposable sandbox, runs the tests and opens a pull request.', icon: 'terminal', ready: true },
  { id: 'templates', title: 'Templates', description: 'Start from a ready workflow or agent and adapt it.', icon: 'layout', ready: true },
  { id: 'artifacts', title: 'Files', description: 'Exports and files produced by agents. Downloads use a link that expires in minutes.', icon: 'file', ready: true },
  { id: 'billing', title: 'Billing', description: 'Cloud computing seats for the Coder and the shared pool of sandbox minutes.', icon: 'card', ready: true },
];

// Plans and prices: src/data/plans.ts (the only plan config of this repo).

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
    title: 'Working today',
    tone: 'done',
    items: [
      { title: 'Workflow compiler', text: 'Excalidraw scenes to validated graphs, with immutable versions.' },
      { title: 'Durable runs', text: 'Retries, timeouts, cancellation, live events and resume after a restart.' },
      { title: 'Approvals and budgets', text: 'Human decisions and a spending limit for each run.' },
      { title: 'Workspace', text: 'Edit steps, start runs, follow them and decide approvals in the browser.' },
      { title: 'Provider keys', text: 'Your own credentials, encrypted and scoped to your user.' },
    ],
  },
  {
    title: 'In progress',
    tone: 'wait',
    items: [{ title: 'Canvas', text: 'Draw directly in the workspace. Today you edit steps or import an .excalidraw file.' }],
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
