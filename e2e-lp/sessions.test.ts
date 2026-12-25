import { test } from 'bun:test';
import { expect, withPage } from './lib';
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

test('the token from older versions is deleted and the session comes from the refresh cookie', withPage(async ({ page }) => {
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
}), 30_000);

test('an expired access token is renewed once and the request repeated', withPage(async ({ page }) => {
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
}), 30_000);

test('a session ended elsewhere sends the person to sign in with the reason', withPage(async ({ page }) => {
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
}), 30_000);

test('the Spanish sign-in page explains an expired session', withPage(async ({ page }) => {
  await mockApi(page, { signedIn: false });
  await page.goto('/es/auth/signin?next=%2Fes%2Fdashboard&reason=expired');
  await expect(page.getByRole('alert')).toHaveText('Tu sesión caducó. Vuelve a iniciar sesión.');
  await expect(page).toHaveURL(/\?next=%2Fes%2Fdashboard$/);
}), 30_000);

test('active sessions: revoke another device, survive a failure, then sign out everywhere', withPage(async ({ page }) => {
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
  await section.getByRole('button', { name: 'Sign out everywhere' }).click();
  await expect(page).toHaveURL(/\/auth\/signin\/?$/);
  expect(deleted).toEqual(['s2', 'all']);
  // A voluntary sign-out shows no notice.
  await expect(page.getByRole('alert')).toHaveCount(0);
}), 30_000);

test('only this device left: no others, and a list that fails is not empty', withPage(async ({ page }) => {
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
}), 30_000);

test('signing out ends the session on the server', withPage(async ({ page }) => {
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
}), 30_000);

// F2: the notice also shows when the revoked session is found on a page load.
for (const code of ['SESSION_REVOKED', 'SESSION_REUSED']) {
  test(`a page load with a ${code} session explains it on the sign-in page`, withPage(async ({ page }) => {
    await mockApi(page);
    await page.route(`${API}/auth/refresh`, (route) => route.fulfill({ status: 401, json: { error: { code } } }));
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/auth\/signin\/?\?next=%2Fdashboard$/);
    await expect(page.getByRole('alert')).toHaveText('This session was ended. Sign in again.');
  }), 30_000);
}

test('an anonymous page load reaches sign-in without a notice', withPage(async ({ page }) => {
  await mockApi(page, { signedIn: false });
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/auth\/signin\/?\?next=%2Fdashboard$/);
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
}), 30_000);

// F3: a sign-out the server did not confirm must say so and must not sign in again by itself.
test('a failed sign-out is reported and the next visit does not sign in silently', withPage(async ({ page }) => {
  const state = await mockApi(page);
  let apiDown = true;
  const logouts: number[] = [];
  await page.route(`${API}/auth/logout`, (route) => {
    if (apiDown) return route.abort('internetdisconnected');
    logouts.push(Date.now());
    state.signedIn = false;
    return route.fulfill({ status: 204 });
  });

  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Acme');
  await page.locator('.ap-profile summary').click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.locator('.ap-profile').getByRole('alert')).toHaveText(
    'You’re still signed in: the server didn’t end this session. Check your connection and try again.',
  );
  await expect(page).toHaveURL(/\/dashboard\/?$/);

  // Web storage holds no token: only the selected workspace and a non-secret flag.
  const stored = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }));
  expect(Object.keys(stored.session)).toEqual([]);
  expect(Object.keys(stored.local).filter((key) => key !== 'workspace_id')).toEqual(['sign_out_pending']);
  expect(stored.local.sign_out_pending).toBe('1');

  // The server is still down: a new visit neither renews the cookie nor enters.
  const refreshes = state.refreshes;
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/auth\/signin\/?\?next=%2Fdashboard$/);
  expect(state.refreshes).toBe(refreshes);

  // The server is back (the cookie would still work): the visit finishes the sign-out instead.
  apiDown = false;
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/auth\/signin\/?\?next=%2Fdashboard$/);
  expect(state.refreshes).toBe(refreshes);
  expect(logouts).toHaveLength(1);
  expect(await page.evaluate(() => localStorage.getItem('sign_out_pending'))).toBeNull();

  // Signing in again works as usual.
  await page.getByLabel('Email').fill('ana@example.com');
  await page.getByLabel('Password', { exact: true }).fill('password-1');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard\/?$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Acme');
}), 30_000);

test('a failed sign-out from the sessions list says so and keeps the page', withPage(async ({ page }) => {
  await mockApi(page);
  await page.route(`${API}/auth/sessions`, (route) => route.fulfill({ json: { data: [session('s1', true, CHROME_MAC)] } }));
  await page.route(`${API}/auth/logout`, (route) => route.fulfill({ status: 503, json: { error: { code: 'UNAVAILABLE' } } }));
  await page.goto('/user/settings#sessions');
  const section = page.locator('#sessions');
  await section.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(section.getByRole('alert')).toContainText('You’re still signed in');
  await expect(page).toHaveURL(/\/user\/settings/);
}), 30_000);

// F5: sign-up offers "Keep me signed in" like sign-in does.
for (const remember of [true, false]) {
  test(`sign-up sends remember=${remember}`, withPage(async ({ page }) => {
    const state = await mockApi(page, { signedIn: false });
    await page.route(`${API}/auth/register`, (route) =>
      route.fulfill({ status: 201, json: { id: 'u1', email: 'ana@example.com' } }),
    );
    const bodies: unknown[] = [];
    await page.route(`${API}/auth/login`, (route) => {
      bodies.push(route.request().postDataJSON());
      state.signedIn = true;
      return route.fulfill({ json: { accessToken: 'token', expiresIn: 900 } });
    });
    await page.goto('/auth/signup');
    const keep = page.getByLabel('Keep me signed in');
    await expect(keep).toBeChecked();
    if (!remember) await keep.uncheck();
    await page.getByLabel('Email').fill('ana@example.com');
    await page.getByLabel('Password', { exact: true }).fill('a-long-password-1');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/dashboard\/?$/);
    expect(bodies).toEqual([{ email: 'ana@example.com', password: 'a-long-password-1', remember }]);
  }), 30_000);
}
