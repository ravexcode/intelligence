import { test } from 'bun:test';
import { expect, withPage } from './lib';

test('landing page renders the hero', withPage(async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle(/Intelligence/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Draw a workflow');
}), 30_000);

test('pricing page renders the plans', withPage(async ({ page }) => {
  await page.goto('/product/pricing');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pricing');
  for (const plan of ['Basic', 'Plus', 'Pro', 'Ultra', 'Max']) {
    await expect(page.getByRole('heading', { name: plan, exact: true })).toBeVisible();
  }
  await expect(page.getByText('Billed monthly · taxes included')).toHaveCount(4);
}), 30_000);

test('unknown routes render the 404 page', withPage(async ({ page }) => {
  const response = await page.goto('/does-not-exist');

  expect(response?.status()).toBe(404);
  await expect(page.getByText('404', { exact: false }).first()).toBeVisible();
}), 30_000);
