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

test('an account without a workspace is guided to its first project', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript(() => localStorage.setItem('subq_access_token', 'token'));
  const sent: Record<string, unknown>[] = [];
  let failWorkflow = true;
  const created = (name: string, body: Record<string, unknown>) => {
    sent.push({ name, ...body });
    return { status: 201, json: { id: name, role: 'OWNER', slug: name, ...body } };
  };
  await page.route(`${API}/workspaces`, (route) =>
    route.request().method() === 'POST'
      ? route.fulfill(created('w2', route.request().postDataJSON()))
      : route.fulfill({ json: { data: [] } }),
  );
  await page.route(`${API}/workspaces/w2/projects`, (route) =>
    route.fulfill(created('p1', route.request().postDataJSON())),
  );
  await page.route(`${API}/workspaces/w2/workflows`, (route) => {
    if (!failWorkflow) return route.fulfill(created('f1', route.request().postDataJSON()));
    failWorkflow = false;
    return route.fulfill({ status: 500, json: { error: { code: 'INTERNAL' } } });
  });

  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/get-started/);
  await page.getByRole('button', { name: 'Start a new project' }).click();

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Enter a project name.')).toBeVisible();
  await expect(page.getByLabel('Project name')).toBeFocused();
  await page.getByLabel('Project name').fill('Apollo');
  await page.keyboard.press('Enter');
  await page.getByLabel('Description').fill('Triage issues');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Workspace name').fill('Acme');
  await page.getByLabel('First workflow (optional)').fill('Triage');
  await page.getByRole('button', { name: 'Review your project' }).click();
  await expect(page.getByRole('heading', { name: 'Apollo' })).toBeVisible();

  // The workflow request fails once; the retry must not repeat what was created.
  await page.getByRole('button', { name: 'Launch' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: 'Launch' }).click();
  await expect(page).toHaveURL(/\/dashboard\/workflows\/?\?id=f1/);
  expect(sent).toEqual([
    { name: 'Acme' },
    { name: 'Apollo', description: 'Triage issues' },
    { name: 'Triage', projectId: 'p1' },
  ]);
});

test('the dashboard shows the week, model usage and projects', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript(() => localStorage.setItem('subq_access_token', 'token'));
  const run = (id: string) => ({ id, status: 'SUCCEEDED', cost: '0', createdAt: new Date().toISOString() });
  await page.route(`${API}/workspaces/w1/runs?*`, (route) =>
    route.fulfill({ json: { data: [run('r1'), run('r2')], nextCursor: null } }),
  );
  await page.route(`${API}/workspaces/w1/usage`, (route) =>
    route.fulfill({
      json: {
        since: '2026-12-01T00:00:00Z',
        runs: [],
        models: [
          { provider: 'a', model: 'model-a', calls: 3, promptTokens: 1, completionTokens: 1, cost: '1.5' },
          { provider: 'b', model: 'model-b', calls: 1, promptTokens: 1, completionTokens: 1, cost: '0.5' },
        ],
      },
    }),
  );
  await page.route(`${API}/workspaces/w1/projects`, (route) =>
    route.fulfill({ json: { data: [{ id: 'p1', name: 'Eclipze', description: null }] } }),
  );
  await page.route(`${API}/workspaces/w1/workflows`, (route) =>
    route.fulfill({ json: { data: [{ id: 'f1', projectId: 'p1', name: 'Triage', latestVersion: 1, updatedAt: '2026-12-01T00:00:00Z' }] } }),
  );

  await page.goto('/dashboard');
  await expect(page.getByText('+2 vs. last week')).toBeVisible();
  await expect(page.getByText('2 runs this week')).toBeVisible();
  await expect(page.getByText('model-a 75%')).toBeVisible();
  await expect(page.getByText('$2.00 USD')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Eclipze' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Triage' })).toHaveAttribute('href', '/dashboard/workflows?id=f1');
});

test('workflows are grouped by project and created in the chosen one', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript(() => localStorage.setItem('subq_access_token', 'token'));
  await page.route(`${API}/workspaces/w1/projects`, (route) =>
    route.fulfill({ json: { data: [{ id: 'p1', name: 'Eclipze' }, { id: 'p2', name: 'Apollo' }] } }),
  );
  let sent: unknown;
  await page.route(`${API}/workspaces/w1/workflows`, (route) => {
    if (route.request().method() === 'POST') {
      sent = route.request().postDataJSON();
      return route.fulfill({ status: 201, json: { id: 'f2' } });
    }
    return route.fulfill({
      json: { data: [{ id: 'f1', projectId: 'p2', name: 'Triage', description: null, latestVersion: 2, updatedAt: '2026-12-01T00:00:00Z' }] },
    });
  });

  await page.goto('/dashboard/workflows');
  await expect(page.getByRole('heading', { name: 'Apollo' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Eclipze' })).toBeHidden();
  await expect(page.getByRole('link', { name: 'Triage' })).toHaveAttribute('href', '/dashboard/workflows?id=f1');

  await page.getByLabel('New workflow name').fill('Report');
  await page.getByLabel('Project', { exact: true }).selectOption('Apollo');
  await page.getByRole('button', { name: 'Create workflow' }).click();
  await expect(page).toHaveURL(/\?id=f2/);
  expect(sent).toEqual({ name: 'Report', projectId: 'p2' });
});

test('steps are placed, moved, connected and removed on the canvas', async ({ page }, testInfo) => {
  await mockApi(page);
  await page.addInitScript(() => localStorage.setItem('subq_access_token', 'token'));
  await page.route(`${API}/workflows/f1`, (route) =>
    route.fulfill({ json: { id: 'f1', name: 'Triage', description: null, draftScene: null, versions: [] } }),
  );
  type Element = { id: string; type: string; x: number; y: number; customData?: { nodeType?: string; branch?: string }; startBinding?: { elementId: string }; endBinding?: { elementId: string } };
  let elements: Element[] = [];
  await page.route(`${API}/workflows/f1/draft`, (route) => {
    elements = route.request().postDataJSON().scene.elements;
    return route.fulfill({ json: { id: 'f1' } });
  });
  const save = async () => {
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page.getByText('Draft saved.')).toBeVisible();
  };
  const shape = (type: string) => elements.find((item) => item.customData?.nodeType === type)!;

  await page.goto('/dashboard/workflows?id=f1');
  const canvas = page.getByRole('group', { name: 'Workflow canvas' });
  const agent = canvas.getByRole('button', { name: 'AI agent', exact: true });
  const output = canvas.getByRole('button', { name: 'Output', exact: true });
  await expect(canvas.locator('.node')).toHaveCount(3);
  await save();
  const before = shape('agent');

  // Move with the pointer, then with the keyboard.
  const center = (await agent.locator('.shape').boundingBox())!;
  await page.mouse.move(center.x + center.width / 2, center.y + center.height / 2);
  await page.mouse.down();
  await page.mouse.move(center.x + center.width / 2 - 150, center.y + center.height / 2, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.press('ArrowDown');
  await save();
  expect(shape('agent').x).toBeLessThan(before.x - 100);
  expect(shape('agent').y).toBeGreaterThanOrEqual(before.y + 8);

  // Place a condition and connect its No path by dragging.
  await page.getByRole('button', { name: 'Add Condition' }).click();
  const area = (await canvas.boundingBox())!;
  await page.mouse.click(area.x + area.width - 130, area.y + area.height / 2);
  const condition = canvas.getByRole('button', { name: 'Condition', exact: true });
  await expect(condition).toHaveAttribute('aria-pressed', 'true');
  const no = (await condition.locator('[data-handle="false"] .knob').boundingBox())!;
  const end = (await output.locator('.shape').boundingBox())!;
  await page.mouse.move(no.x + no.width / 2, no.y + no.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(canvas.locator('.edge')).toHaveCount(3);

  // The connect tool also works with two clicks; the free path is Yes.
  await page.getByRole('button', { name: 'Connect steps' }).click();
  await condition.click();
  await agent.click();
  await expect(canvas.locator('.edge')).toHaveCount(4);
  await page.screenshot({ path: testInfo.outputPath('canvas.png') });
  await save();
  const paths = elements.filter((item) => item.startBinding?.elementId === shape('condition').id);
  expect(paths.map((item) => [item.customData?.branch, item.endBinding?.elementId]).sort()).toEqual([
    ['false', shape('output').id],
    ['true', shape('agent').id],
  ]);

  // Removing a step removes its arrows; undo brings everything back.
  await condition.click();
  await page.keyboard.press('Delete');
  await expect(canvas.locator('.node')).toHaveCount(3);
  await expect(canvas.locator('.edge')).toHaveCount(2);
  await page.keyboard.press('Control+z');
  await expect(canvas.locator('.edge')).toHaveCount(4);

  // Double click opens the fields of the step.
  await agent.dblclick();
  await expect(page.locator('li.selected').getByLabel('Step name')).toBeFocused();
});

test('a viewer can look around the canvas but not change it', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript(() => localStorage.setItem('subq_access_token', 'token'));
  await page.route(`${API}/workspaces`, (route) =>
    route.fulfill({ json: { data: [{ id: 'w1', name: 'Acme', slug: 'acme', role: 'VIEWER' }], nextCursor: null } }),
  );
  await page.route(`${API}/workflows/f1`, (route) =>
    route.fulfill({ json: { id: 'f1', name: 'Triage', description: null, draftScene: null, versions: [] } }),
  );
  await page.goto('/dashboard/workflows?id=f1');
  const canvas = page.getByRole('group', { name: 'Workflow canvas' });
  await canvas.getByRole('button', { name: 'AI agent', exact: true }).click();
  await page.keyboard.press('Delete');
  await expect(canvas.locator('.node')).toHaveCount(3);
  await expect(page.getByRole('toolbar', { name: 'Canvas tools' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Zoom in' })).toBeVisible();
});

for (const role of ['ADMIN', 'MEMBER']) {
  test(`team settings for the ${role} role`, async ({ page }) => {
    await mockApi(page);
    await page.addInitScript(() => localStorage.setItem('subq_access_token', 'token'));
    let team = { id: 'w1', name: 'Acme', slug: 'acme', role, description: null as string | null };
    await page.route(`${API}/workspaces`, (route) => route.fulfill({ json: { data: [team] } }));
    await page.route(`${API}/workspaces/w1`, (route) => {
      expect(route.request().method()).toBe('PATCH');
      team = { ...team, ...route.request().postDataJSON() };
      return route.fulfill({ json: team });
    });
    await page.goto('/dashboard');
    await page.getByRole('link', { name: 'Settings', exact: true }).click();

    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1 })).toHaveText('Team settings');
    await expect(main.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
    const name = main.getByLabel('Name', { exact: true });
    if (role === 'MEMBER') {
      await expect(name).toBeDisabled();
      await expect(main.getByText('Only team admins can change this.')).toBeVisible();
      return;
    }
    await name.fill('Support');
    await main.getByLabel('Description (optional)').fill('Answers customers');
    await main.getByRole('button', { name: 'Save changes' }).click();
    await expect(main.getByText('Team saved.')).toBeVisible();
    await expect(page.getByRole('complementary').locator('summary').first()).toHaveText('Support');
    expect(team.description).toBe('Answers customers');
  });
}

test('a user edits their name, password, language and connectors', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript(() => localStorage.setItem('subq_access_token', 'token'));
  let user = { sub: 'u1', email: 'ana@example.com', emailVerified: true, name: null as string | null };
  await page.route(`${API}/auth/me`, (route) => {
    if (route.request().method() === 'PATCH') user = { ...user, ...route.request().postDataJSON() };
    return route.fulfill({ json: { user } });
  });
  await page.route(`${API}/auth/change-password`, (route) =>
    route.request().postDataJSON().currentPassword === 'old-password'
      ? route.fulfill({ json: { accessToken: 'new-token' } })
      : route.fulfill({ status: 400, json: { error: { code: 'INVALID_PASSWORD' } } }),
  );
  let connection: unknown;
  await page.route(`${API}/connection-strings`, (route) => {
    if (route.request().method() !== 'POST') return route.fulfill({ json: { data: [] } });
    connection = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: { id: 'c1', name: 'Turso', hint: 'libsql://…' } });
  });

  await page.goto('/user/settings');
  await page.locator('#me-name').fill('Ana Ruiz');
  await page.getByRole('button', { name: 'Save name' }).click();
  await expect(page.getByText('Name saved.')).toBeVisible();
  await expect(page.locator('.ap-profile')).toContainText('Ana Ruiz');

  await page.getByLabel('Current password').fill('wrong');
  await page.getByLabel('New password').fill('new-password');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Your current password isn’t right.')).toBeVisible();
  await page.getByLabel('Current password').fill('old-password');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Password changed.')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('subq_access_token'))).toBe('new-token');

  for (const name of ['Supabase', 'InsForge', 'Neon', 'Prisma Postgres', 'Turso']) {
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Turso' }).click();
  await page.getByLabel('Connection string').fill('libsql://db.turso.io?authToken=x');
  await page.getByRole('button', { name: 'Save connection' }).click();
  await expect.poll(() => connection).toEqual({ name: 'Turso', connectionString: 'libsql://db.turso.io?authToken=x' });

  await expect(page.locator('#sign-out').getByRole('button', { name: 'Sign out' })).toBeVisible();
  await page.getByRole('link', { name: 'Español' }).click();
  await expect(page).toHaveURL(/\/es\/user\/settings/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tu configuración');
});

test('settings stay read-only while the API cannot save them', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript(() => localStorage.setItem('subq_access_token', 'token'));
  await page.goto('/user/settings');
  await expect(page.getByRole('button', { name: 'Save name' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Change password' })).toBeDisabled();
  await page.goto('/dashboard/settings');
  await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled();
});
