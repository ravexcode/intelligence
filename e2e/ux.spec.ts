import { expect, test } from '@playwright/test';
import { API, mockApi } from './mock-api';

const days = (count: number) => new Date(Date.now() - count * 86_400_000).toISOString();
const workflow = (id: string, latestVersion: number | null) => ({
  id,
  projectId: 'p1',
  name: `Flow ${id}`,
  description: null,
  latestVersion,
  updatedAt: '2026-12-01T00:00:00Z',
});

test.describe('dashboard before the first run', () => {
  test('a new workspace gets one action: create a workflow', async ({ page }) => {
    await mockApi(page);
    await page.goto('/dashboard');
    const firstRun = page.getByRole('region', { name: 'Run your first workflow' });
    await expect(firstRun).toBeVisible();
    await expect(firstRun.getByRole('link')).toHaveCount(1);
    await expect(firstRun.getByRole('link', { name: 'Create workflow' })).toHaveAttribute('href', '/dashboard/workflows#wf-name');
    // Nothing measured yet: no chart, no cost.
    await expect(page.getByText('This week')).toHaveCount(0);
    await expect(page.getByText('Model cost this month')).toHaveCount(0);

    await firstRun.getByRole('link', { name: 'Create workflow' }).click();
    await expect(page.getByLabel('New workflow name')).toBeFocused();
  });

  test('a draft leads to its editor to publish, then to run with an optional provider', async ({ page }) => {
    await mockApi(page);
    let workflows = [workflow('f1', null)];
    await page.route(`${API}/workspaces/w1/workflows`, (route) => route.fulfill({ json: { data: workflows } }));
    await page.goto('/dashboard');
    const firstRun = page.getByRole('region', { name: 'Run your first workflow' });
    await expect(firstRun.getByRole('link', { name: 'Publish version' })).toHaveAttribute('href', '/dashboard/workflows?id=f1');
    await expect(firstRun.getByRole('link', { name: 'Add a model provider' })).toHaveCount(0);

    workflows = [workflow('f1', 1)];
    await page.reload();
    await expect(firstRun.getByRole('link', { name: 'Start run' })).toHaveAttribute('href', '/dashboard/workflows?id=f1');
    await expect(firstRun.getByRole('link', { name: 'Add a model provider' })).toHaveAttribute('href', '/user/settings#providers');
  });

  test('a viewer sees no write actions', async ({ page }) => {
    await mockApi(page, { role: 'VIEWER' });
    await page.goto('/es/dashboard');
    await expect(page.getByRole('heading', { name: 'Aún no hay ejecuciones' })).toBeVisible();
    await expect(page.getByText('Una persona con permiso de edición puede iniciar la primera ejecución.')).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: /Crear|Nuevo proyecto/ })).toHaveCount(0);
  });
});

test('a failing usage read does not hide the week', async ({ page }) => {
  await mockApi(page);
  await page.route(`${API}/workspaces/w1/runs?*`, (route) =>
    route.fulfill({ json: { data: [{ id: 'r1', status: 'SUCCEEDED', cost: '0', createdAt: days(1) }], nextCursor: null } }),
  );
  await page.route(`${API}/workspaces/w1/usage`, (route) => route.fulfill({ status: 500, json: { error: { code: 'INTERNAL' } } }));
  await page.goto('/dashboard');
  await expect(page.getByText('1 run this week')).toBeVisible();
  const usage = page.getByRole('region', { name: 'AI agents usage' });
  await expect(usage.getByRole('alert')).toHaveText(/Couldn’t load this section\./);
  await expect(page.getByText('Model cost this month')).toHaveCount(0);
});

test('two empty weeks are not compared', async ({ page }) => {
  await mockApi(page);
  await page.route(`${API}/workspaces/w1/runs?*`, (route) =>
    route.fulfill({ json: { data: [{ id: 'r1', status: 'SUCCEEDED', cost: '0', createdAt: days(40) }], nextCursor: null } }),
  );
  await page.goto('/dashboard');
  await expect(page.getByText('No runs this week')).toBeVisible();
  await expect(page.getByText('Same as last week')).toHaveCount(0);
});

test('filters without matches offer to clear them; 403 offers no retry', async ({ page }) => {
  await mockApi(page);
  await page.route(`${API}/workspaces/w1/runs?*`, (route) => {
    const status = new URL(route.request().url()).searchParams.get('status');
    const data = status ? [] : [{ id: 'r1', status: 'SUCCEEDED', cost: '0', createdAt: days(1), startedAt: null, finishedAt: null, workflow: { id: 'f1', name: 'Triage', version: 1 } }];
    return route.fulfill({ json: { data, nextCursor: null } });
  });
  await page.goto('/dashboard/runs');
  await page.getByRole('button', { name: 'Failed' }).click();
  await expect(page.getByRole('heading', { name: 'No results' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByRole('link', { name: 'Triage' })).toBeVisible();

  await page.route(`${API}/workspaces/w1/approvals`, (route) => route.fulfill({ status: 403, json: { error: { code: 'FORBIDDEN' } } }));
  await page.goto('/dashboard/approvals');
  await expect(page.getByRole('alert')).toHaveText('You don’t have access to this action.');
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
});

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('the menu opens with focus inside, closes on Escape and returns focus', async ({ page }) => {
    await mockApi(page);
    await page.goto('/dashboard');
    const open = page.getByRole('button', { name: 'Open menu' });
    await open.click();
    const close = page.getByRole('button', { name: 'Close menu' });
    await expect(close).toBeFocused();
    await expect(open).toHaveAttribute('aria-expanded', 'true');
    // Targets are at least 44 px tall.
    const box = await page.getByRole('link', { name: 'Workflows' }).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Escape');
    await expect(close).toBeHidden();
    await expect(open).toBeFocused();

    await open.click();
    await close.click();
    await expect(close).toBeHidden();
    await expect(open).toBeFocused();
  });

  for (const width of [320, 390]) {
    test(`no horizontal page scroll at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await mockApi(page);
      await page.route(`${API}/workspaces/w1/runs?*`, (route) =>
        route.fulfill({
          json: {
            data: [{ id: 'r1', status: 'WAITING_APPROVAL', cost: '0.0123', createdAt: days(1), startedAt: days(1), finishedAt: null, workflow: { id: 'f1', name: 'A workflow with a rather long name', version: 3 } }],
            nextCursor: null,
          },
        }),
      );
      for (const path of ['/dashboard', '/es/dashboard/runs', '/user/settings']) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, path).toBeLessThanOrEqual(0);
      }
    });
  }
});
