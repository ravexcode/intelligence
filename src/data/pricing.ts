// Copy of the public pricing page (src/pages/product/pricing.astro). English is the
// key; Spanish lives in src/i18n/es-pages.ts. Every answer must match what
// ../backend enforces (src/billing/*, src/routes/billing.ts, docs/billing.md).
// No run quotas, "unlimited", SSO, dedicated sandboxes, trials, yearly prices or
// support promises: the code has none of them.

export const pricingFaqs: { q: string; a: string }[] = [
  { q: 'What is a minute?', a: 'Time a cloud sandbox exists, from creation to deletion, measured in seconds per Coder turn and rounded up. Idle time counts. It is not CPU time.' },
  { q: 'How does a team share minutes?', a: 'Every seat adds its minutes to one pool for the workspace and billing period. Any member with a seat draws from it. Size and how many sandboxes run at once follow the seat of the member who starts the task.' },
  { q: 'What happens when the pool runs out?', a: 'New sandboxes don’t start until the next billing period. A running turn reserved its time before it started, so it finishes within that reservation. There are no overage charges.' },
  { q: 'Can I add or remove seats during the month?', a: 'The workspace owner can. Adding a seat is charged right away for the rest of the period and adds its minutes in the same proportion. Removing a seat has no refund and doesn’t reduce this period’s pool; the next invoice uses the new number.' },
  { q: 'Who can buy and assign seats?', a: 'Only the workspace owner opens Stripe Checkout and the billing portal. The owner or an admin assigns each seat to a member. Members without a seat can’t start cloud tasks.' },
  { q: 'What if I cancel or a payment fails?', a: 'Cancelling from the billing portal keeps cloud computing until the end of the paid period. If a payment fails, new sandboxes pause while Stripe retries; running ones finish. If every retry fails, cloud computing stops.' },
  { q: 'Are AI credits included?', a: 'Yes, on paid seats. Each seat includes AI credits on Intelligence’s keys, added to one pool for the workspace (Plus $6, Pro $12, Ultra $24, Max $48 a month) and used first. When the pool runs out, calls continue on your workspace or personal provider key if it serves that model; that provider bills you directly, not Intelligence. An owner or admin can turn that fallback off; then calls stop until the next period. Models the credits don’t cover always use your own key. Unused credits don’t carry over. Basic always needs your own key.' },
  { q: 'Are taxes included?', a: 'Yes. Listed prices include taxes. Stripe charges exactly the price on this page; nothing is added at checkout.' },
  { q: 'Do agents get direct push access?', a: 'No. The Coder works in a sandbox, pushes to its own intelligence/ branch and opens a pull request. A person decides the merge.' },
  { q: 'Is there a free trial or yearly billing?', a: 'No. Paid seats are billed monthly in U.S. dollars, taxes included. Basic is free and has no cloud computing.' },
];

/** Workspace features available on every plan, Basic included. */
export const workspaceRows = ['Workflows and runs', 'Agents and approvals', 'Kanban, GitHub and ERD', 'Planner', 'MCP server'];
