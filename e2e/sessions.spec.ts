import { expect, test } from '@playwright/test';
import { API, mockApi } from './mock-api';

const CHROME_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const FIREFOX_LINUX = 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0';

const session = (id: string, current: boolean, userAgent: string | null) => ({
  id,
  current,
  userAgent,
  ip: '10.0.0.x',
  createdAt: '2026-12-01T00:00:00Z',
  lastUsedAt: '2026-12-20T10:00:00Z',
  expiresAt: '2027-01-20T00:00:00Z',
});

test('the token from older versions is deleted and the session comes from the refresh cookie', async ({ page }) => {
  const state = await mockApi(page);
  await page.addInitScript(() => {
    localStorage.setItem('subq_access_token', 'old');
    sessionStorage.setItem('subq_access_token', 'old');
  });
  const auth: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/auth/me')) auth.push(request.headers().authorization ?? '');
  });

  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Acme');
  expect(state.refreshes).toBe(1);
  expect(auth).toEqual(['Bearer token']);
  expect(await page.evaluate(() => [localStorage.getItem('subq_access_token'), sessionStorage.getItem('subq_access_token')])).toEqual([
    null,
    null,
  ]);
});

test('an expired access token is renewed once and the request repeated', async ({ page }) => {
  const state = await mockApi(page);
  let rejected = false;
  await page.route(`${API}/workspaces/w1/projects`, (route) => {
    if (!rejected) {
      rejected = true;
      return route.fulfill({ status: 401, json: { error: { code: 'UNAUTHORIZED' } } });
    }
    return route.fulfill({ json: { data: [{ id: 'p1', name: 'Eclipze', description: null }] } });
  });
  await page.goto('/dashboard/workflows');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Workflows');
  await expect.poll(() => state.refreshes).toBe(2);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a session ended elsewhere sends the person to sign in with the reason', async ({ page }) => {
  const state = await mockApi(page);
  await page.route(`${API}/workspaces/w1/workflows`, (route) => {
    state.signedIn = false;
    return route.fulfill({ status: 401, json: { error: { code: 'UNAUTHORIZED' } } });
  });
  await page.route(`${API}/auth/refresh`, (route) =>
    state.signedIn
      ? route.fulfill({ json: { accessToken: 'token' } })
      : route.fulfill({ status: 401, json: { error: { code: 'SESSION_REUSED' } } }),
  );

  await page.goto('/dashboard/workflows');
  await expect(page).toHaveURL(/\/auth\/signin\/?\?next=%2Fdashboard%2Fworkflows$/);
  await expect(page.getByRole('alert')).toHaveText('This session was ended. Sign in again.');
});

test('the Spanish sign-in page explains an expired session', async ({ page }) => {
  await mockApi(page, { signedIn: false });
  await page.goto('/es/auth/signin?next=%2Fes%2Fdashboard&reason=expired');
  await expect(page.getByRole('alert')).toHaveText('Tu sesión caducó. Vuelve a iniciar sesión.');
  await expect(page).toHaveURL(/\?next=%2Fes%2Fdashboard$/);
});

test('active sessions: revoke another device, survive a failure, then sign out everywhere', async ({ page }) => {
  const state = await mockApi(page);
  let sessions = [session('s1', true, CHROME_MAC), session('s2', false, FIREFOX_LINUX), session('s3', false, null)];
  const deleted: string[] = [];
  let failNext = false;
  await page.route(`${API}/auth/sessions`, (route) => {
    if (route.request().method() === 'DELETE') {
      deleted.push('all');
      state.signedIn = false;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: { data: sessions } });
  });
  await page.route(`${API}/auth/sessions/*`, (route) => {
    const id = route.request().url().split('/').pop()!;
    if (failNext) {
      failNext = false;
      return route.abort('internetdisconnected');
    }
    deleted.push(id);
    sessions = sessions.filter((item) => item.id !== id);
    return route.fulfill({ status: 204 });
  });

  await page.goto('/user/settings#sessions');
  const section = page.locator('#sessions');
  const rows = section.locator('li');
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText('Chrome · macOS');
  await expect(rows.first()).toContainText('This device');
  await expect(section).toContainText('Firefox · Linux');
  await expect(section).toContainText('Unknown device');
  await expect(section).not.toContainText('10.0.0');

  // A network failure keeps the row and says so.
  failNext = true;
  await section.getByRole('button', { name: 'Revoke session: Unknown device' }).click();
  await expect(section.getByText('Sign out this device?')).toBeVisible();
  await section.getByRole('button', { name: 'Revoke session', exact: true }).click();
  await expect(section.getByRole('alert')).toBeVisible();
  await expect(rows).toHaveCount(3);

  await section.getByRole('button', { name: 'Revoke session: Firefox · Linux' }).click();
  await section.getByRole('button', { name: 'Revoke session', exact: true }).click();
  await expect(section.getByRole('status').filter({ hasText: 'Session revoked' })).toBeVisible();
  await expect(rows).toHaveCount(2);
  expect(deleted).toEqual(['s2']);

  await section.getByRole('button', { name: 'Sign out everywhere' }).click();
  await expect(section.getByText('This includes this device.')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('sessions.png'), fullPage: false });
  await section.getByRole('button', { name: 'Sign out everywhere' }).click();
  await expect(page).toHaveURL(/\/auth\/signin\/?$/);
  expect(deleted).toEqual(['s2', 'all']);
  // A voluntary sign-out shows no notice.
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('only this device left: no others, and a list that fails is not empty', async ({ page }) => {
  await mockApi(page);
  let fail = true;
  await page.route(`${API}/auth/sessions`, (route) => {
    if (fail) {
      fail = false;
      return route.fulfill({ status: 500, json: { error: { code: 'INTERNAL' } } });
    }
    return route.fulfill({ json: { data: [session('s1', true, CHROME_MAC)] } });
  });
  await page.goto('/user/settings');
  const section = page.locator('#sessions');
  await expect(section.getByText('Couldn’t load this section.')).toBeVisible();
  await expect(section.getByText('No other active sessions')).toHaveCount(0);
  await section.getByRole('button', { name: 'Try again' }).click();
  await expect(section.getByText('No other active sessions')).toBeVisible();
});

test('signing out ends the session on the server', async ({ page }) => {
  const state = await mockApi(page);
  let loggedOut = false;
  await page.route(`${API}/auth/logout`, (route) => {
    loggedOut = true;
    state.signedIn = false;
    return route.fulfill({ status: 204 });
  });
  await page.goto('/dashboard');
  await page.locator('.ap-profile summary').click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/auth\/signin\/?$/);
  expect(loggedOut).toBe(true);
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/auth\/signin\/?\?next=/);
});
