import { describe, test } from 'bun:test';
import { expect, withPage } from './lib';
import { API, mockApi } from './mock-api';

/**
 * Phase 3 screens: run retry and failed jobs, workspace limits and
 * integrations, Database ERD, pinned agent step. All API calls are mocked.
 */

const failedRun = {
  id: 'r1',
  status: 'FAILED',
  budget: '1',
  cost: '0.0123',
  startedAt: '2026-12-22T10:00:00Z',
  finishedAt: '2026-12-22T10:00:05Z',
  createdAt: '2026-12-22T10:00:00Z',
  retryOfId: null,
  workflowVersionId: 'wv3',
  workflow: { id: 'wf1', name: 'Triage', version: 3 },
  input: { issue: 7 },
  output: null,
  error: { code: 'STEP_FAILED', message: 'The model timed out' },
  nodes: [{ id: 'n1', type: 'agent', label: 'Classify' }],
  steps: [
    {
      id: 's1',
      nodeId: 'n1',
      status: 'FAILED',
      attempt: 3,
      input: null,
      output: null,
      error: { message: 'Timeout' },
      startedAt: '2026-12-22T10:00:00Z',
      finishedAt: '2026-12-22T10:00:05Z',
      usage: { calls: 2, promptTokens: 1200, completionTokens: 300, cost: '0.0123' },
    },
  ],
  events: [],
  approvals: [],
};

describe('runs (FE9)', () => {
  test('retry a failed run, open the new one and see the cost per step', withPage(async ({ page }) => {
    await mockApi(page);
    const retried = { ...failedRun, id: 'r2', status: 'QUEUED', retryOfId: 'r1', error: null, steps: [], startedAt: null, finishedAt: null };
    await page.route(`${API}/runs/r1?*`, (route) => route.fulfill({ json: failedRun }));
    await page.route(`${API}/runs/r2?*`, (route) => route.fulfill({ json: retried }));
    let retries = 0;
    await page.route(`${API}/runs/r1/retry`, (route) => {
      retries++;
      return route.fulfill({ status: 202, json: { runId: 'r2', retryOfId: 'r1' } });
    });
    await page.goto('/dashboard/runs?id=r1');
    const usage = page.getByText(/2 model calls, [\d,]+ tokens/);
    await expect(usage).toBeVisible();
    const stepUsage = await usage.textContent();
    await expect(page.getByRole('link', { name: '3', exact: true })).toHaveAttribute('href', '/dashboard/runs?version=wv3&v=3');
    await page.getByRole('button', { name: 'Retry run' }).click();
    await expect(page).toHaveURL(/\/dashboard\/runs\?id=r2$/);
    await expect(page.getByText('This run retries an earlier one.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open the original run' })).toHaveAttribute('href', '/dashboard/runs?id=r1');
    expect(retries).toBe(1);
    expect(stepUsage).toBe('2 model calls, 1,500 tokens');
  }), 30_000);

  test('a viewer cannot retry', withPage(async ({ page }) => {
    await mockApi(page, { role: 'VIEWER' });
    await page.route(`${API}/runs/r1?*`, (route) => route.fulfill({ json: failedRun }));
    await page.goto('/dashboard/runs?id=r1');
    await expect(page.getByText('The model timed out')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Retry run' })).toHaveCount(0);
  }), 30_000);

  test('filter by version and read failed queue jobs as an admin', withPage(async ({ page }) => {
    await mockApi(page, { role: 'ADMIN' });
    const asked: string[] = [];
    await page.route(`${API}/workspaces/w1/runs?*`, (route) => {
      asked.push(new URL(route.request().url()).searchParams.get('versionId') ?? '');
      return route.fulfill({ json: { data: [{ ...failedRun, retryOfId: 'r0' }], nextCursor: null } });
    });
    await page.route(`${API}/workspaces/w1/failed-jobs*`, (route) =>
      route.fulfill({ json: { data: [{ queue: 'workflow-runs', jobId: 'j1', name: 'run', runId: 'r1aaaaaaaa', attemptsMade: 3, failedReason: 'Worker lost the lease', failedAt: '2026-12-22T10:01:00Z', createdAt: '2026-12-22T10:00:00Z' }] } }),
    );
    await page.goto('/dashboard/runs?version=wv3&v=3');
    await expect(page.getByText('Only runs of version 3')).toBeVisible();
    await expect(page.getByRole('row', { name: /Triage/ })).toContainText('Retry');
    expect(asked[0]).toBe('wv3');
    await page.getByText('Failed queue jobs').click();
    await expect(page.getByText('Worker lost the lease')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Run r1aaaaaa' })).toBeVisible();
    await page.getByRole('button', { name: 'Show all versions' }).click();
    await expect(page).toHaveURL(/\/dashboard\/runs$/);
  }), 30_000);

  test('without a queue the failed jobs say so', withPage(async ({ page }) => {
    await mockApi(page, { role: 'OWNER' });
    await page.route(`${API}/workspaces/w1/failed-jobs*`, (route) => route.fulfill({ status: 503, json: { error: { code: 'QUEUE_UNAVAILABLE', message: 'x' } } }));
    await page.goto('/dashboard/runs');
    await page.getByText('Failed queue jobs').click();
    await expect(page.getByText('This server has no run queue, so there are no queue jobs to show.')).toBeVisible();
  }), 30_000);
});

const limits = (extra: Record<string, unknown> = {}) => ({
  monthlyBudget: '50',
  hardStop: true,
  alertThresholds: [50, 80, 100],
  period: { start: '2026-12-01T00:00:00Z', end: '2027-01-01T00:00:00Z' },
  spent: '42.5',
  remaining: '7.5',
  exhausted: false,
  updatedAt: '2026-12-10T00:00:00Z',
  alerts: [{ threshold: 50, spent: '25.1', monthlyBudget: '50', createdAt: '2026-12-15T00:00:00Z' }],
  ...extra,
});

describe('workspace limits and integrations (FE8)', () => {
  test('an owner sets the budget and thresholds', withPage(async ({ page }) => {
    await mockApi(page, { role: 'OWNER' });
    const sent: unknown[] = [];
    await page.route(`${API}/workspaces/w1/limits`, (route) => {
      if (route.request().method() === 'PUT') {
        sent.push(route.request().postDataJSON());
        return route.fulfill({ json: limits({ monthlyBudget: '80' }) });
      }
      return route.fulfill({ json: limits() });
    });
    await page.goto('/dashboard/settings');
    const section = page.locator('#limits');
    await expect(section.getByText('$42.50 of $50.00 spent in December 2026.')).toBeVisible();
    await expect(section.getByRole('meter', { name: 'Monthly budget used' })).toHaveAttribute('aria-valuenow', '85');
    await expect(section.getByText('50% reached: $25.10 of $50.00')).toBeVisible();
    await section.getByLabel('Email alerts at (% of the budget)').fill('50, 50');
    await section.getByRole('button', { name: 'Save limits' }).click();
    await expect(section.getByText('Check this value.')).toBeVisible();
    expect(sent).toEqual([]);
    await section.getByLabel('Email alerts at (% of the budget)').fill('90, 50');
    await section.getByLabel('Monthly budget in USD (optional)').fill('80');
    await section.getByRole('button', { name: 'Save limits' }).click();
    await expect(section.getByText('Limits saved.')).toBeVisible();
    expect(sent).toEqual([{ monthlyBudget: '80', hardStop: true, alertThresholds: [50, 90] }]);
  }), 30_000);

  test('a member sees the integrations but no limits and no buttons', withPage(async ({ page }) => {
    await mockApi(page, { role: 'MEMBER' });
    await page.route(`${API}/workspaces/w1/integrations*`, (route) =>
      route.fulfill({ json: { data: [{ id: 'i1', kind: 'LLM_PROVIDER', provider: 'anthropic', name: 'Team Anthropic', hint: 'sk-…abcd', createdAt: '', updatedAt: '' }] } }),
    );
    await page.goto('/dashboard/settings');
    await expect(page.locator('#limits')).toHaveCount(0);
    const section = page.locator('#integrations');
    await expect(section.getByText('Team Anthropic')).toBeVisible();
    await expect(section.getByText('sk-…abcd')).toBeVisible();
    await expect(section.getByRole('button', { name: /Delete/ })).toHaveCount(0);
    await expect(section.getByText('Owners and admins add and remove workspace keys.')).toBeVisible();
  }), 30_000);

  test('an admin shares a personal key with the workspace', withPage(async ({ page }) => {
    await mockApi(page, { role: 'ADMIN' });
    await page.route(`${API}/workspaces/w1/limits`, (route) => route.fulfill({ json: limits() }));
    const items: unknown[] = [];
    let imported: unknown;
    await page.route(`${API}/workspaces/w1/integrations*`, (route) => route.fulfill({ json: { data: items } }));
    await page.route(`${API}/workspaces/w1/integrations/import`, (route) => {
      imported = route.request().postDataJSON();
      const created = { id: 'i2', kind: 'LLM_PROVIDER', provider: 'openai', name: 'Shared OpenAI', hint: 'sk-…1234', createdAt: '', updatedAt: '' };
      items.push(created);
      return route.fulfill({ status: 201, json: created });
    });
    await page.route(`${API}/providers`, (route) => route.fulfill({ json: { data: [{ id: '0b0e8c1e-0000-4000-8000-000000000001', name: 'My OpenAI', provider: 'openai', hint: 'sk-…1234' }] } }));
    await page.goto('/dashboard/settings');
    const section = page.locator('#integrations');
    await section.getByText('Share one of my keys').click();
    await section.getByLabel('Name in the workspace (optional)').fill('Shared OpenAI');
    await section.getByRole('button', { name: 'Share with the workspace' }).click();
    await expect(section.getByText('Shared OpenAI is now shared with the workspace.')).toBeVisible();
    expect(imported).toEqual({ userSecretId: '0b0e8c1e-0000-4000-8000-000000000001', name: 'Shared OpenAI' });
  }), 30_000);

  test('usage shows cost by project and agent and the budget', withPage(async ({ page }) => {
    await mockApi(page, { role: 'OWNER' });
    await page.route(`${API}/workspaces/w1/limits`, (route) => route.fulfill({ json: limits({ exhausted: true, spent: '50', remaining: '0' }) }));
    await page.route(`${API}/workspaces/w1/usage*`, (route) =>
      route.fulfill({
        json: {
          since: '2026-12-01T00:00:00Z',
          models: [{ provider: 'anthropic', model: 'claude', calls: 3, promptTokens: 10, completionTokens: 5, cost: '0.3' }],
          projects: [{ projectId: 'p1', name: 'Website', calls: 3, promptTokens: 10, completionTokens: 5, cost: '0.3' }],
          agents: [{ agentId: null, name: null, calls: 3, promptTokens: 10, completionTokens: 5, cost: '0.3' }],
          runs: [],
        },
      }),
    );
    await page.goto('/dashboard/usage');
    await expect(page.getByRole('row', { name: /Website/ })).toContainText('$0.30');
    await expect(page.getByText('Steps without a saved agent')).toBeVisible();
    await expect(page.getByText('The budget is used up. New runs and tests are blocked until next month or until you raise it.')).toBeVisible();
  }), 30_000);
});

const erdSchema = {
  id: 'e1',
  projectId: null,
  name: 'Main database',
  version: 2,
  tableCount: 2,
  createdAt: '2026-12-20T00:00:00Z',
  updatedAt: '2026-12-21T00:00:00Z',
  document: {
    tables: [
      { name: 'User', columns: [{ name: 'id', type: 'String', primaryKey: true, default: 'uuid()' }, { name: 'role', type: 'Role' }], indexes: [] },
      { name: 'Post', columns: [{ name: 'id', type: 'Int', primaryKey: true }, { name: 'authorId', type: 'String' }], indexes: [{ columns: ['authorId'] }] },
    ],
    enums: [{ name: 'Role', values: ['ADMIN', 'MEMBER'] }],
    relations: [{ fromTable: 'Post', fromColumns: ['authorId'], toTable: 'User', toColumns: ['id'], onDelete: 'Cascade' }],
  },
};

describe('Database ERD (FE7)', () => {
  test('import a schema.prisma; a parse error keeps the text', withPage(async ({ page }) => {
    await mockApi(page);
    const bodies: unknown[] = [];
    await page.route(`${API}/workspaces/w1/erd-schemas`, (route) => {
      if (route.request().method() !== 'POST') return route.fulfill({ json: { data: [] } });
      const body = route.request().postDataJSON();
      bodies.push(body);
      if (bodies.length === 1) return route.fulfill({ status: 422, json: { error: { code: 'PRISMA_PARSE_ERROR', message: 'Campo inválido "oops" (línea 2)' } } });
      return route.fulfill({ status: 201, json: erdSchema });
    });
    await page.route(`${API}/erd-schemas/e1`, (route) => route.fulfill({ json: erdSchema }));
    await page.goto('/dashboard/erd');
    await expect(page.getByRole('heading', { name: 'No schemas yet' })).toBeVisible();
    await page.getByLabel('Schema name').fill('Main database');
    await page.getByLabel('Or paste it').fill('model User {\n  oops\n}');
    await page.getByRole('button', { name: 'Import Prisma schema' }).click();
    await expect(page.getByRole('alert')).toContainText('Schema couldn’t be imported');
    await expect(page.getByRole('alert')).toContainText('línea 2');
    await expect(page.getByLabel('Or paste it')).toHaveValue('model User {\n  oops\n}');
    await page.getByLabel('Or paste it').fill('model User {\n  id String @id\n}');
    await page.getByRole('button', { name: 'Import Prisma schema' }).click();
    await expect(page).toHaveURL(/\/dashboard\/erd\?id=e1$/);
    expect(bodies[1]).toEqual({ name: 'Main database', prismaSchema: 'model User {\n  id String @id\n}' });
  }), 30_000);

  test('inspect tables, relations and enums, filter, and export', withPage(async ({ page }) => {
    await mockApi(page);
    await page.route(`${API}/erd-schemas/e1`, (route) => route.fulfill({ json: erdSchema }));
    await page.route(`${API}/erd-schemas/e1/issues`, (route) => route.fulfill({ json: { data: [] } }));
    await page.route(`${API}/erd-schemas/e1/export/prisma`, (route) => route.fulfill({ json: { version: 2, source: 'model User {\n  id String @id\n}\n' } }));
    await page.goto('/es/dashboard/erd?id=e1');
    await expect(page.getByRole('heading', { name: 'Main database' })).toBeVisible();
    await page.getByText('Post', { exact: true }).click();
    await expect(page.getByText('Post.authorId → User.id')).toBeVisible();
    await expect(page.getByText('Al borrar: Cascade')).toBeVisible();
    await expect(page.getByText('ADMIN · MEMBER')).toBeVisible();
    await page.getByPlaceholder('Buscar una tabla o columna').fill('author');
    await expect(page.locator('.erd-table')).toHaveCount(1);
    await page.captureDownloads();
    await page.getByRole('button', { name: 'Exportar esquema de Prisma' }).click();
    expect((await page.readDownload()).name).toBe('schema.prisma');
  }), 30_000);

  test('a stale version on re-import reloads and says so', withPage(async ({ page }) => {
    await mockApi(page);
    let reads = 0;
    await page.route(`${API}/erd-schemas/e1`, (route) => {
      reads++;
      return route.fulfill({ json: { ...erdSchema, version: reads > 1 ? 3 : 2 } });
    });
    const sent: unknown[] = [];
    await page.route(`${API}/erd-schemas/e1/import/prisma`, (route) => {
      sent.push(route.request().postDataJSON());
      return route.fulfill({ status: 409, json: { error: { code: 'ERD_VERSION_CONFLICT', message: 'x' } } });
    });
    await page.goto('/dashboard/erd?id=e1');
    await page.getByText('Replace with another schema.prisma').click();
    await page.getByLabel('Or paste it').fill('model A {\n  id Int @id\n}');
    await page.getByRole('button', { name: 'Import Prisma schema' }).click();
    await expect(page.getByText('Someone saved this schema first. It was reloaded; try again.')).toBeVisible();
    expect(sent).toEqual([{ source: 'model A {\n  id Int @id\n}', version: 2 }]);
    expect(reads).toBeGreaterThan(1);
  }), 30_000);

  test('a viewer reads but cannot import, rename or delete', withPage(async ({ page }) => {
    await mockApi(page, { role: 'VIEWER' });
    await page.route(`${API}/erd-schemas/e1`, (route) => route.fulfill({ json: erdSchema }));
    await page.goto('/dashboard/erd?id=e1');
    await expect(page.getByRole('heading', { name: 'Main database' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Manage' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Delete schema' })).toHaveCount(0);
  }), 30_000);
});
