import { expect, test, type Page } from '@playwright/test';

const API = '**/api/v1';

/** Answers the backend calls the overview makes, so the test needs no server. */
async function mockApi(page: Page) {
  const list = (data: unknown[]) => ({ json: { data, nextCursor: null } });
  await page.route(`${API}/**`, (route) => route.fulfill(list([])));
  await page.route(`${API}/auth/login`, (route) => route.fulfill({ json: { accessToken: 'token' } }));
  await page.route(`${API}/auth/oauth/providers`, (route) => route.fulfill({ json: { providers: [] } }));
  await page.route(`${API}/auth/me`, (route) =>
    route.fulfill({ json: { user: { sub: 'u1', email: 'ana@example.com', emailVerified: true } } }),
  );
  await page.route(`${API}/workspaces`, (route) =>
    route.fulfill(list([{ id: 'w1', name: 'Acme', slug: 'acme', role: 'OWNER' }])),
  );
  await page.route(`${API}/workspaces/w1/usage`, (route) =>
    route.fulfill({ json: { since: '2026-12-01T00:00:00Z', models: [], runs: [] } }),
  );
}

test('a visitor signs in and reaches the page they asked for', async ({ page }) => {
  await mockApi(page);
  await page.goto('/dashboard/workflows');
  await expect(page).toHaveURL(/\/auth\/signin\/?\?next=/);

  await page.getByLabel('Email').fill('ana@example.com');
  await page.getByLabel('Password', { exact: true }).fill('password-1');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL(/\/dashboard\/workflows/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Workflows');
  await expect(page.getByText('No workflows yet')).toBeVisible();
});

test('the OAuth callback keeps the token and opens the dashboard in Spanish', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript(() => localStorage.setItem('lang', 'es'));
  await page.goto('/auth/callback#token=token');

  await expect(page).toHaveURL(/\/es\/dashboard/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Acme');
  await expect(page.getByText('Primeros pasos')).toBeVisible();
});

test('the language switcher changes the page and the document language', async ({ page }) => {
  await page.goto('/product/pricing');
  await page.getByRole('link', { name: 'Español' }).first().click();

  await expect(page).toHaveURL(/\/es\/product\/pricing/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Precios');
});

test('the run list follows the cursor past 100 runs', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript(() => localStorage.setItem('subq_access_token', 'token'));
  const runs = Array.from({ length: 110 }, (_, index) => ({
    id: `r${index}`,
    status: 'SUCCEEDED',
    cost: '0',
    createdAt: '2026-12-01T00:00:00Z',
    startedAt: null,
    finishedAt: null,
    workflow: { id: 'f1', name: `Run ${index}`, version: 1 },
  }));
  await page.route(`${API}/workspaces/w1/runs?*`, (route) => {
    const query = new URL(route.request().url()).searchParams;
    const start = query.has('cursor') ? runs.findIndex((run) => run.id === query.get('cursor')) + 1 : 0;
    const data = runs.slice(start, start + Number(query.get('limit')));
    const more = start + data.length < runs.length;
    return route.fulfill({ json: { data, nextCursor: more ? data.at(-1)?.id : null } });
  });

  await page.goto('/dashboard/runs');
  const rows = page.locator('tbody tr');
  for (const total of [25, 50, 75, 100]) {
    await expect(rows).toHaveCount(total);
    await page.getByRole('button', { name: 'Show more' }).click();
  }
  await expect(rows).toHaveCount(110);
  await expect(page.getByRole('link', { name: 'Run 109', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show more' })).toBeHidden();
});

test('a new workflow protects edits while saving and before leaving', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript(() => localStorage.setItem('subq_access_token', 'token'));
  await page.route(`${API}/workflows/f1`, (route) =>
    route.fulfill({ json: { id: 'f1', name: 'Triage', description: null, draftScene: null, versions: [] } }),
  );
  let finishSave = () => {};
  const saving = new Promise<void>((resolve) => (finishSave = resolve));
  await page.route(`${API}/workflows/f1/draft`, async (route) => {
    await saving;
    await route.fulfill({ json: { id: 'f1' } });
  });
  const warnsOnLeave = () =>
    page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));

  await page.goto('/dashboard/workflows?id=f1');
  const prompt = page.getByLabel('Instructions');
  await expect(prompt).toBeVisible();
  expect(await warnsOnLeave()).toBe(false);

  await prompt.fill('Summarize the issue');
  await expect.poll(warnsOnLeave).toBe(true);

  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(prompt).toBeDisabled();
  finishSave();
  await expect(page.getByText('Draft saved.')).toBeVisible();
  await expect(prompt).toBeEnabled();
  expect(await warnsOnLeave()).toBe(false);
});

test('the built sign-in pages link GitHub to the configured API', async ({ request }) => {
  for (const path of ['/auth/signin', '/auth/signup', '/es/auth/signin', '/es/auth/signup']) {
    const html = await (await request.get(path)).text();
    expect(html).toContain('href="https://api.example.com/api/v1/auth/oauth/github"');
    expect(html).not.toContain('localhost:3000');
  }
});
