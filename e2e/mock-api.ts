import type { Page } from '@playwright/test';

export const API = '**/api/v1';

/**
 * Answers the backend calls every workspace page makes, so tests need no server.
 * The refresh cookie is simulated: `/auth/refresh` succeeds while `signedIn` is true.
 * Routes added later take precedence, so a test can override any of these.
 */
export async function mockApi(page: Page, { signedIn = true, role = 'OWNER' } = {}) {
  const state = { signedIn, refreshes: 0 };
  const list = (data: unknown[]) => ({ json: { data, nextCursor: null } });
  await page.route(`${API}/**`, (route) => route.fulfill(list([])));
  await page.route(`${API}/auth/login`, (route) => {
    state.signedIn = true;
    return route.fulfill({ json: { accessToken: 'token', expiresIn: 900 } });
  });
  await page.route(`${API}/auth/refresh`, (route) => {
    state.refreshes++;
    return state.signedIn
      ? route.fulfill({ json: { accessToken: 'token', expiresIn: 900 } })
      : route.fulfill({ status: 401, json: { error: { code: 'SESSION_INVALID' } } });
  });
  await page.route(`${API}/auth/logout`, (route) => {
    state.signedIn = false;
    return route.fulfill({ status: 204 });
  });
  await page.route(`${API}/auth/oauth/providers`, (route) => route.fulfill({ json: { providers: [] } }));
  await page.route(`${API}/auth/me`, (route) =>
    route.fulfill({ json: { user: { sub: 'u1', email: 'ana@example.com', emailVerified: true } } }),
  );
  await page.route(`${API}/workspaces`, (route) =>
    route.fulfill(list([{ id: 'w1', name: 'Acme', slug: 'acme', role }])),
  );
  await page.route(`${API}/workspaces/w1/usage`, (route) =>
    route.fulfill({ json: { since: '2026-12-01T00:00:00Z', models: [], runs: [] } }),
  );
  return state;
}
