import { expect, test, type Page } from '@playwright/test';
import { API, mockApi } from './mock-api';
import { TOOLS, board, card, installation, issue, mockAgent, repo, version } from './fixtures';

/**
 * Visual check of the new screens. Runs only with SCREENSHOT_DIR set, e.g.
 * SCREENSHOT_DIR=/tmp/shots bunx playwright test e2e/screenshots.spec.ts
 */
const dir = process.env.SCREENSHOT_DIR;
test.skip(!dir, 'Set SCREENSHOT_DIR to capture screenshots.');

const sizes = { desktop: { width: 1280, height: 860 }, mobile: { width: 390, height: 844 } };

async function shoot(page: Page, name: string) {
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}

async function mockEverything(page: Page) {
  await mockApi(page);
  await page.route(`${API}/agents/tools`, (route) => route.fulfill({ json: { data: TOOLS } }));
  await page.route(`${API}/workspaces/w1/agents`, (route) =>
    route.fulfill({
      json: {
        data: [
          { id: 'a1', projectId: 'p1', name: 'Triage bot', description: 'Labels new issues', updatedAt: '2026-12-20T10:00:00Z', latestVersion: version(3) },
          { id: 'a2', projectId: null, name: 'Release notes', description: null, updatedAt: '2026-12-18T10:00:00Z', latestVersion: version(1, { model: 'openai/gpt-5' }) },
        ],
      },
    }),
  );
  await page.route(`${API}/workspaces/w1/projects`, (route) => route.fulfill({ json: { data: [{ id: 'p1', name: 'Eclipze', description: null }] } }));
  await mockAgent(page);
  await page.route(`${API}/agents/a1/versions`, (route) =>
    route.fulfill({ json: { data: [version(3, { note: 'Restaurada desde la versión 1', instructions: 'Summarize the issue.\nPropose labels.' }), version(2, { model: 'openai/gpt-5' }), version(1)] } }),
  );
  await page.route(`${API}/agents/a1/test-cases`, (route) =>
    route.fulfill({
      json: {
        data: [
          { id: 'tc1', name: 'Crash report', input: 'The app crashes when I upload a 20 MB file.', expected: 'bug', createdAt: '2026-12-20T10:00:00Z' },
          { id: 'tc2', name: 'Login question', input: 'How do I reset my password?', expected: 'question', createdAt: '2026-12-20T10:05:00Z' },
        ],
      },
    }),
  );
  const run = (id: string, v: number, name: string | null, passed: boolean | null, createdAt: string) => ({
    id, testCaseId: null, version: v, status: 'SUCCEEDED', input: 'x', output: passed ? 'Label: bug' : 'Label: question', error: null, passed,
    model: 'anthropic/claude-sonnet-4-5', cost: 0.0012, durationMs: 1400, promptTokens: 120, completionTokens: 40, testCaseName: name, createdAt,
  });
  await page.route(`${API}/agents/a1/test-runs*`, (route) =>
    route.fulfill({ json: { data: [run('r1', 3, 'Crash report', true, '2026-12-21T11:00:00Z'), run('r2', 2, 'Crash report', false, '2026-12-21T10:00:00Z'), run('r3', 2, null, null, '2026-12-21T09:00:00Z')] } }),
  );
  await page.route(`${API}/agents/a1/agents-md*`, (route) =>
    route.fulfill({ json: { version: 3, filename: 'AGENTS.md', content: '# AGENTS.md\n\nInstructions for the **Triage bot** agent.\n\n## Model\n\n- anthropic/claude-sonnet-4-5\n\n## Tools\n\n- github_read\n' } }),
  );
  await page.route(`${API}/workspaces/w1/members`, (route) =>
    route.fulfill({
      json: {
        data: [
          { id: 'u1', email: 'ana@example.com', name: 'Ana Torres', role: 'OWNER', joinedAt: '2026-11-01T00:00:00Z' },
          { id: 'u2', email: 'bo@example.com', name: null, role: 'ADMIN', joinedAt: '2026-11-12T00:00:00Z' },
          { id: 'u3', email: 'cy@example.com', name: 'Cy', role: 'VIEWER', joinedAt: '2026-12-02T00:00:00Z' },
        ],
      },
    }),
  );
  await page.route(`${API}/workspaces/w1/invitations`, (route) =>
    route.fulfill({ json: { data: [{ id: 'i1', email: 'dana@example.com', role: 'MEMBER', status: 'PENDING', expiresAt: '2026-12-28T00:00:00Z', createdAt: '2026-12-21T00:00:00Z', invitedById: 'u1' }] } }),
  );
  await page.route(`${API}/boards/b1/cards/*/comments`, (route) =>
    route.fulfill({ json: { data: [{ id: 'cm1', cardId: 'k1', authorId: 'a1', authorType: 'AGENT', body: 'Linked the PR that rotates tokens.', createdAt: '2026-12-21T10:00:00Z' }, { id: 'cm2', cardId: 'k1', authorId: 'u1', authorType: 'USER', body: 'Thanks, reviewing today.', createdAt: '2026-12-21T11:00:00Z' }] } }),
  );
  await page.route(`${API}/workspaces/w1/boards`, (route) =>
    route.fulfill({ json: { data: [{ id: 'b1', name: 'Sprint 12', description: null, updatedAt: '2026-12-20T10:00:00Z', cardCount: 4 }] } }),
  );
  await page.route(`${API}/boards/b1`, (route) =>
    route.fulfill({
      json: board([
        card('k1', 'c1', { title: 'Rotate refresh tokens', priority: 'HIGH', labels: ['auth'], assigneeAgentId: 'a1', commentCount: 2, links: [{ type: 'pull_request', url: 'https://github.com/acme/api/pull/9' }], dueAt: '2026-12-30T12:00:00Z' }),
        card('k2', 'c1', { title: 'Write the sessions spec', position: 1, description: 'Cookie only, no storage.', assigneeUserId: 'u1', dueAt: '2026-12-01T12:00:00Z' }),
        card('k3', 'c2', { title: 'Kanban screen', priority: 'URGENT' }),
        card('k4', 'c3', { title: 'Mobile menu', priority: 'LOW' }),
      ]),
    }),
  );
  await page.route(`${API}/workspaces/w1/github`, (route) => route.fulfill({ json: { configured: true, installation, repositoryCount: 2 } }));
  await page.route(`${API}/workspaces/w1/repositories`, (route) =>
    route.fulfill({ json: { data: [repo, { ...repo, id: 'r2', fullName: 'acme/web', private: false, issueCount: 1 }] } }),
  );
  await page.route(`${API}/workspaces/w1/issues*`, (route) =>
    route.fulfill({
      json: {
        data: [
          issue('n12', { title: 'Sessions expire after 15 minutes' }),
          issue('n9', { isPullRequest: true, merged: true, state: 'closed', title: 'Fix login redirect' }),
          issue('n3', { title: 'Kanban board does not load on Safari', repository: 'acme/web' }),
        ],
      },
    }),
  );
  await page.route(`${API}/auth/sessions`, (route) =>
    route.fulfill({
      json: {
        data: [
          { id: 's1', current: true, userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0', createdAt: '2026-12-01T00:00:00Z', lastUsedAt: '2026-12-21T10:00:00Z', expiresAt: '2027-01-20T00:00:00Z' },
          { id: 's2', current: false, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', createdAt: '2026-12-02T00:00:00Z', lastUsedAt: '2026-12-19T08:00:00Z', expiresAt: '2027-01-20T00:00:00Z' },
          { id: 's3', current: false, userAgent: null, createdAt: '2026-12-03T00:00:00Z', lastUsedAt: '2026-12-10T08:00:00Z', expiresAt: '2027-01-20T00:00:00Z' },
        ],
      },
    }),
  );
}

const pages: [string, string][] = [
  ['dashboard-first-run', '/dashboard'],
  ['agents', '/dashboard/agents'],
  ['agent-detail', '/dashboard/agents?id=a1'],
  ['kanban-list', '/dashboard/kanban'],
  ['kanban-board', '/dashboard/kanban?id=b1'],
  ['repositories', '/dashboard/repositories'],
  ['issues', '/es/dashboard/issues'],
  ['sessions', '/user/settings#sessions'],
  ['erd', '/dashboard/erd'],
  ['members', '/user/profiles'],
  ['members-es', '/es/user/profiles'],
];

for (const [size, viewport] of Object.entries(sizes)) {
  test(`invite while signed out at ${size}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await mockApi(page, { signedIn: false });
    await page.goto('/es/invite?token=tok_1234567890abcdef');
    await expect(page.getByRole('link', { name: 'Inicia sesión para aceptar' })).toBeVisible();
    await shoot(page, `invite-signed-out-es-${size}`);
  });
}

for (const [size, viewport] of Object.entries(sizes)) {
  test(`screens at ${size}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(viewport);
    await mockEverything(page);
    for (const [name, path] of pages) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await shoot(page, `${name}-${size}`);
    }
    await page.goto('/dashboard/kanban?id=b1');
    await page.getByRole('button', { name: 'Edit Rotate refresh tokens' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: `${dir}/kanban-card-${size}.png` });
    await page.goto('/invite?token=tok_1234567890abcdef');
    await expect(page.getByRole('button', { name: 'Accept invitation' })).toBeVisible();
    await shoot(page, `invite-signed-in-${size}`);
    if (size === 'mobile') {
      await page.goto('/dashboard/agents');
      await page.getByRole('button', { name: 'Open menu' }).click();
      await page.screenshot({ path: `${dir}/menu-mobile.png` });
    }
  });
}
