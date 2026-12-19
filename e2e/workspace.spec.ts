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
