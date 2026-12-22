import type { WorkflowSummary } from './api';

export type FirstRunStep = 'create' | 'publish' | 'run';
export type FirstRunProgress = { step: FirstRunStep; workflowId: string | null; done: FirstRunStep[] };

const newest = (a: WorkflowSummary, b: WorkflowSummary) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt);

/**
 * The next thing to do before the first run, followed on one workflow: the
 * newest published one, else the newest draft. Only confirmed data counts.
 */
export function firstRunProgress(workflows: WorkflowSummary[]): FirstRunProgress {
  const sorted = [...workflows].sort(newest);
  const published = sorted.find((item) => item.latestVersion !== null);
  if (published) return { step: 'run', workflowId: published.id, done: ['create', 'publish'] };
  const draft = sorted[0];
  if (draft) return { step: 'publish', workflowId: draft.id, done: ['create'] };
  return { step: 'create', workflowId: null, done: [] };
}
