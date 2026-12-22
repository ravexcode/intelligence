import type { Page } from '@playwright/test';
import { API } from './mock-api';

/** Backend payloads shared by the screen tests and the screenshots. */

export const version = (n: number, extra: Record<string, unknown> = {}) => ({
  id: `v${n}`,
  version: n,
  instructions: 'Summarize the issue and propose next steps.',
  model: 'anthropic/claude-sonnet-4-5',
  fallbackModel: null,
  tools: ['github_read'],
  maxSteps: 10,
  timeoutMs: 120_000,
  maxCost: 0.5,
  temperature: null,
  note: null,
  createdAt: '2026-12-20T10:00:00Z',
  ...extra,
});

export const TOOLS = [
  { id: 'http_request', label: 'HTTP request', description: 'x', writes: false },
  { id: 'github_read', label: 'GitHub (read)', description: 'x', writes: false },
  { id: 'github_write', label: 'GitHub (write)', description: 'x', writes: true },
];

export async function mockAgent(page: Page) {
  const versions = [version(1)];
  const agent = () => ({
    id: 'a1',
    projectId: null,
    name: 'Triage bot',
    description: 'Labels new issues',
    updatedAt: '2026-12-20T10:00:00Z',
    latestVersion: versions[0],
    versionCount: versions.length,
    testCaseCount: 0,
  });
  await page.route(`${API}/agents/tools`, (route) => route.fulfill({ json: { data: TOOLS } }));
  await page.route(`${API}/agents/a1`, (route) => route.fulfill({ json: agent() }));
  return { versions, agent };
}

export const board = (cards: Record<string, unknown>[]) => ({
  id: 'b1',
  name: 'Sprint 12',
  description: null,
  columns: [
    { id: 'c1', name: 'To do', position: 0 },
    { id: 'c2', name: 'In progress', position: 1 },
    { id: 'c3', name: 'Done', position: 2 },
  ],
  cards,
});

export const card = (id: string, columnId: string, extra: Record<string, unknown> = {}) => ({
  id,
  columnId,
  title: `Card ${id}`,
  description: null,
  position: 0,
  priority: 'MEDIUM',
  labels: [],
  version: 1,
  updatedAt: '2026-12-20T10:00:00Z',
  ...extra,
});

export const repo = {
  id: 'r1',
  fullName: 'acme/api',
  private: true,
  defaultBranch: 'main',
  htmlUrl: 'https://github.com/acme/api',
  issueCount: 2,
};

export const issue = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  repositoryId: 'r1',
  repository: 'acme/api',
  number: Number(id.slice(1)),
  title: `Issue ${id}`,
  state: 'open',
  isPullRequest: false,
  merged: null,
  authorLogin: 'ana',
  labels: [],
  htmlUrl: `https://github.com/acme/api/issues/${id.slice(1)}`,
  githubUpdatedAt: '2026-12-19T10:00:00Z',
  ...extra,
});

export const installation = { id: 'i1', accountLogin: 'acme', accountType: 'Organization', suspendedAt: null };
