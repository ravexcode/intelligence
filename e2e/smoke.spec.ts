import { expect, test } from '@playwright/test';

test('landing page renders the hero', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle(/Intelligence/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Draw a workflow');
});

test('pricing page renders the plans', async ({ page }) => {
  await page.goto('/product/pricing');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pricing');
  // Monthly billing only: there is no billing-period switch any more.
  for (const plan of ['Basic', 'Plus', 'Pro', 'Ultra', 'Max']) {
    await expect(page.getByRole('heading', { name: plan, exact: true })).toBeVisible();
  }
  await expect(page.getByText('Billed monthly · taxes included')).toHaveCount(4);
});

test('unknown routes render the 404 page', async ({ page }) => {
  const response = await page.goto('/does-not-exist');

  expect(response?.status()).toBe(404);
  await expect(page.getByText('404', { exact: false }).first()).toBeVisible();
});
