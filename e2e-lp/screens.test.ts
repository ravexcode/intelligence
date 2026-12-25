import { describe, test } from 'bun:test';
import { expect, withPage } from './lib';
import { API, mockApi } from './mock-api';
import { TOOLS, board, card, installation, issue, mockAgent, repo, version } from './fixtures';

describe('agents', () => {
  test('create the first agent: it saves version 1 with the chosen tools', withPage(async ({ page }) => {
    await mockApi(page);
    await page.route(`${API}/agents/tools`, (route) => route.fulfill({ json: { data: TOOLS } }));
    let sent: Record<string, unknown> | undefined;
    await page.route(`${API}/workspaces/w1/agents`, (route) => {
      if (route.request().method() !== 'POST') return route.fulfill({ json: { data: [] } });
      sent = route.request().postDataJSON();
      return route.fulfill({ status: 201, json: { id: 'a1' } });
    });
    await mockAgent(page);

    await page.goto('/dashboard/agents');
    await expect(page.getByRole('heading', { name: 'No agents yet' })).toBeVisible();
    await page.getByRole('main').getByRole('button', { name: 'Create agent' }).first().click();
    await expect(page.getByLabel('Name', { exact: true })).toBeFocused();
    await page.getByLabel('Name', { exact: true }).fill('Triage bot');
    await page.getByLabel('Instructions').fill('Summarize the issue.');
    await page.getByLabel('Model', { exact: true }).fill('anthropic/claude-sonnet-4-5');
    await page.getByLabel(/GitHub \(read\)/).check();
    await page.getByLabel('Timeout (seconds)').fill('60');
    await page.getByRole('main').getByRole('button', { name: 'Create agent' }).click();

    await expect(page).toHaveURL(/\/dashboard\/agents\?id=a1/);
    expect(sent).toEqual({
      name: 'Triage bot',
      config: {
        instructions: 'Summarize the issue.',
        model: 'anthropic/claude-sonnet-4-5',
        fallbackModel: null,
        tools: ['github_read'],
        mcpTools: [],
        maxSteps: 10,
        timeoutMs: 60_000,
        maxCost: null,
        temperature: null,
      },
    });
  }), 30_000);

  test('a failed create keeps every value and marks the field', withPage(async ({ page }) => {
    await mockApi(page);
    await page.route(`${API}/agents/tools`, (route) => route.fulfill({ json: { data: TOOLS } }));
    await page.route(`${API}/workspaces/w1/agents`, (route) =>
      route.request().method() !== 'POST'
        ? route.fulfill({ json: { data: [] } })
        : route.fulfill({
            status: 422,
            json: { error: { code: 'VALIDATION_ERROR', message: JSON.stringify([{ path: 'config.model', message: 'x' }]) } },
          }),
    );
    await page.goto('/dashboard/agents');
    await page.getByRole('main').getByRole('button', { name: 'Create agent' }).first().click();
    await page.getByLabel('Name', { exact: true }).fill('Triage bot');
    await page.getByLabel('Instructions').fill('Summarize the issue.');
    await page.getByLabel('Model', { exact: true }).fill('bad model');
    await page.getByRole('main').getByRole('button', { name: 'Create agent' }).click();
    await expect(page.getByText('Check the form. Some values aren’t valid.')).toBeVisible();
    await expect(page.getByLabel('Model', { exact: true })).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText('Check this value.')).toBeVisible();
    await expect(page.getByLabel('Instructions')).toHaveValue('Summarize the issue.');
  }), 30_000);

  test('test a chosen version, then save a new version', withPage(async ({ page }) => {
    await mockApi(page);
    const { versions } = await mockAgent(page);
    let tested: unknown;
    let finish = () => {};
    const gate = new Promise<void>((resolve) => (finish = resolve));
    let failFirst = true;
    await page.route(`${API}/agents/a1/playground`, async (route) => {
      tested = route.request().postDataJSON();
      if (failFirst) {
        failFirst = false;
        return route.fulfill({ status: 422, json: { error: { code: 'LLM_NOT_CONFIGURED' } } });
      }
      await gate;
      return route.fulfill({
        json: {
          version: 1,
          data: [{ id: 't1', version: 1, status: 'SUCCEEDED', input: 'Bug report', output: 'Label: bug', error: null, model: 'claude', cost: 0.0021, durationMs: 1840, promptTokens: 10, completionTokens: 5 }],
        },
      });
    });
    let saved: Record<string, unknown> | undefined;
    await page.route(`${API}/agents/a1/versions`, (route) => {
      if (route.request().method() === 'POST') {
        saved = route.request().postDataJSON();
        const next = version(2, { ...saved, note: saved!.note ?? null });
        versions.unshift(next);
        return route.fulfill({ status: 201, json: next });
      }
      return route.fulfill({ json: { data: versions } });
    });

    await page.goto('/dashboard/agents?id=a1');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Triage bot');
    await expect(page.getByRole('region', { name: 'Allowed tools' })).toContainText('GitHub (read)');

    const input = page.getByLabel('Input', { exact: true });
    await input.fill('Bug report');
    await page.getByRole('button', { name: 'Run test' }).click();
    await expect(page.getByText('Add a model provider key in your settings to run tests.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Add a model provider' })).toHaveAttribute('href', '/user/settings#providers');
    await expect(input).toHaveValue('Bug report');

    await page.getByRole('button', { name: 'Run test' }).click();
    await expect(page.getByRole('button', { name: 'Running test…' })).toBeDisabled();
    finish();
    await expect(page.getByText('Label: bug')).toBeVisible();
    await expect(page.getByText('1.8 s')).toBeVisible();
    expect(tested).toEqual({ version: 1, input: 'Bug report' });

    await page.locator('#ver-maxSteps').fill('20');
    await page.locator('#ver-note').fill('More steps');
    await page.getByRole('button', { name: 'Save new version' }).click();
    await expect(page.getByText('Version 2 saved.')).toBeVisible();
    expect(saved).toMatchObject({ maxSteps: 20, note: 'More steps', tools: ['github_read'], maxCost: 0.5 });
    await expect(page.getByRole('region', { name: 'Versions' }).getByRole('listitem')).toHaveCount(2);
  }), 30_000);

  test('a viewer reads agents but cannot create, edit or test', withPage(async ({ page }) => {
    await mockApi(page, { role: 'VIEWER' });
    await mockAgent(page);
    await page.route(`${API}/agents/a1/versions`, (route) => route.fulfill({ json: { data: [version(1)] } }));
    await page.goto('/dashboard/agents?id=a1');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Triage bot');
    await expect(page.getByRole('button', { name: 'Run test' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Save new version' })).toHaveCount(0);
  }), 30_000);
});

describe('kanban', () => {
  test('create a board from the empty list', withPage(async ({ page }) => {
    await mockApi(page);
    let sent: unknown;
    await page.route(`${API}/workspaces/w1/boards`, (route) => {
      if (route.request().method() !== 'POST') return route.fulfill({ json: { data: [] } });
      sent = route.request().postDataJSON();
      return route.fulfill({ status: 201, json: board([]) });
    });
    await page.route(`${API}/boards/b1`, (route) => route.fulfill({ json: board([]) }));
    await page.goto('/dashboard/kanban');
    await expect(page.getByRole('heading', { name: 'No boards yet' })).toBeVisible();
    await page.getByLabel('New board name').fill('Sprint 12');
    await page.getByRole('button', { name: 'Create board' }).click();
    await expect(page).toHaveURL(/\/dashboard\/kanban\?id=b1/);
    expect(sent).toEqual({ name: 'Sprint 12' });
    await expect(page.getByText('No cards')).toHaveCount(3);
  }), 30_000);

  test('add a card, move it with the selector, and recover from a conflict', withPage(async ({ page }) => {
    await mockApi(page);
    let cards = [card('k1', 'c1')];
    let loads = 0;
    await page.route(`${API}/boards/b1`, (route) => {
      loads++;
      return route.fulfill({ json: board(cards) });
    });
    let created: unknown;
    await page.route(`${API}/boards/b1/cards`, (route) => {
      created = route.request().postDataJSON();
      const next = card('k2', 'c2', { title: 'Write tests', position: 0 });
      cards = [...cards, next];
      return route.fulfill({ status: 201, json: next });
    });
    const moves: unknown[] = [];
    await page.route(`${API}/boards/b1/cards/*/move`, (route) => {
      const body = route.request().postDataJSON<{ columnId: string; position: number; version: number }>();
      moves.push(body);
      if (moves.length === 2) {
        // Someone else edited it meanwhile.
        cards = cards.map((item) => (item.id === 'k2' ? { ...item, version: 2, title: 'Write more tests' } : item));
        return route.fulfill({ status: 409, json: { error: { code: 'CARD_CONFLICT' } } });
      }
      cards = cards.map((item) => (item.id === 'k1' ? { ...item, columnId: body.columnId, position: body.position, version: 2 } : item));
      return route.fulfill({ json: cards.find((item) => item.id === 'k1') });
    });

    await page.goto('/dashboard/kanban?id=b1');
    await page.getByLabel('New card').fill('Write tests');
    await page.getByLabel('Column', { exact: true }).first().selectOption('In progress');
    await page.getByLabel('Priority').selectOption('HIGH');
    await page.getByRole('button', { name: 'Add card' }).click();
    await expect(page.getByRole('region', { name: /In progress/ }).getByRole('heading', { name: 'Write tests' })).toBeVisible();
    expect(created).toEqual({ title: 'Write tests', columnId: 'c2', priority: 'HIGH' });

    await page.getByLabel('Move Card k1 to…').selectOption('In progress');
    await expect(page.getByRole('status').filter({ hasText: 'Moved to In progress.' })).toBeVisible();
    await expect(page.getByRole('region', { name: /In progress/ }).getByRole('heading', { name: 'Card k1' })).toBeVisible();
    expect(moves[0]).toEqual({ columnId: 'c2', position: 1, version: 1 });

    const before = loads;
    await page.getByLabel('Move Write tests to…').selectOption('Done');
    await expect(page.getByText('This card changed. Review it and try again.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Write more tests' })).toBeVisible();
    expect(loads).toBeGreaterThan(before);
  }), 30_000);

  test('on a phone one column shows at a time', withPage(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await mockApi(page);
    await page.route(`${API}/boards/b1`, (route) => route.fulfill({ json: board([card('k1', 'c1'), card('k2', 'c3')]) }));
    await page.goto('/dashboard/kanban?id=b1');
    await page.loadStylesheets();
    const k1 = page.getByRole('heading', { name: 'Card k1' });
    const k2 = page.getByRole('heading', { name: 'Card k2' });
    await expect(k1).toBeVisible();
    await expect(k2).toBeHidden();
    await page.locator('#kb-column').selectOption({ label: 'Done (1)' });
    await expect(k2).toBeVisible();
    await expect(k1).toBeHidden();
  }), 30_000);
});

describe('GitHub', () => {
  test('not configured on the server', withPage(async ({ page }) => {
    await mockApi(page);
    await page.route(`${API}/workspaces/w1/github`, (route) => route.fulfill({ json: { configured: false, installation: null, repositoryCount: 0 } }));
    await page.goto('/es/dashboard/repositories');
    await expect(page.getByRole('heading', { name: 'GitHub no está disponible' })).toBeVisible();
  }), 30_000);

  test('only admins connect; members are told who can', withPage(async ({ page }) => {
    await mockApi(page);
    await page.route(`${API}/workspaces/w1/github`, (route) => route.fulfill({ json: { configured: true, installation: null, repositoryCount: 0 } }));
    await page.route(`${API}/workspaces/w1/github/install`, (route) =>
      route.fulfill({ json: { url: '/dashboard/repositories?github=error&reason=forbidden' } }),
    );
    await page.goto('/dashboard/repositories');
    await page.getByRole('button', { name: 'Connect GitHub' }).click();
    await expect(page.getByText('Your GitHub account can’t access that installation, or you aren’t a workspace admin.')).toBeVisible();
    await expect(page).toHaveURL(/\/dashboard\/repositories\/?$/);
  }), 30_000);

  test('a member sees no connect button', withPage(async ({ page }) => {
    await mockApi(page, { role: 'MEMBER' });
    await page.route(`${API}/workspaces/w1/github`, (route) => route.fulfill({ json: { configured: true, installation: null, repositoryCount: 0 } }));
    await page.goto('/dashboard/issues');
    await expect(page.getByText('Ask a workspace owner or admin to connect GitHub.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Connect GitHub' })).toHaveCount(0);
  }), 30_000);

  test('connected: repositories, sync, and the link to their issues', withPage(async ({ page }) => {
    await mockApi(page);
    let repos: (typeof repo)[] = [];
    await page.route(`${API}/workspaces/w1/github`, (route) => route.fulfill({ json: { configured: true, installation, repositoryCount: repos.length } }));
    await page.route(`${API}/workspaces/w1/repositories`, (route) => route.fulfill({ json: { data: repos } }));
    let finish = () => {};
    const gate = new Promise<void>((resolve) => (finish = resolve));
    await page.route(`${API}/workspaces/w1/github/sync`, async (route) => {
      await gate;
      repos = [repo];
      return route.fulfill({ json: { repositories: 1, issues: 2 } });
    });
    await page.goto('/dashboard/repositories');
    await expect(page.getByText('Connected to acme')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No repositories available' })).toBeVisible();
    await page.getByRole('button', { name: 'Sync' }).click();
    await expect(page.getByRole('button', { name: 'Syncing…' })).toBeDisabled();
    finish();
    await expect(page.getByText('Synced 1 repositories and 2 issues.')).toBeVisible();
    await expect(page.getByRole('link', { name: /acme\/api/ })).toHaveAttribute('href', 'https://github.com/acme/api');
    await page.getByRole('link', { name: '2 issues and pull requests' }).click();
    await expect(page).toHaveURL(/\/dashboard\/issues\?repo=r1/);
    await expect(page.getByLabel('Repository')).toHaveValue('r1');
  }), 30_000);

  test('issues: filters go to the API; no matches offer to clear them', withPage(async ({ page }) => {
    await mockApi(page);
    await page.route(`${API}/workspaces/w1/github`, (route) => route.fulfill({ json: { configured: true, installation, repositoryCount: 1 } }));
    await page.route(`${API}/workspaces/w1/repositories`, (route) => route.fulfill({ json: { data: [repo] } }));
    const queries: string[] = [];
    await page.route(`${API}/workspaces/w1/issues*`, (route) => {
      const params = new URL(route.request().url()).searchParams;
      queries.push(params.toString());
      const data =
        params.get('type') === 'pull_request'
          ? []
          : [issue('n7'), issue('n9', { isPullRequest: true, merged: true, state: 'closed', title: 'Fix login' })];
      return route.fulfill({ json: { data } });
    });
    await page.goto('/dashboard/issues');
    await expect(page.getByRole('link', { name: 'Issue n7' })).toHaveAttribute('href', 'https://github.com/acme/api/issues/7');
    await expect(page.getByText('acme/api #7')).toBeVisible();
    await expect(page.getByText('Merged')).toBeVisible();
    expect(queries[0]).toBe('state=open&type=all');

    await page.getByLabel('Type').selectOption('pull_request');
    await expect(page.getByRole('heading', { name: 'No results' })).toBeVisible();
    expect(queries.at(-1)).toBe('state=open&type=pull_request');
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.getByRole('link', { name: 'Issue n7' })).toBeVisible();
  }), 30_000);

  test('issues before the first sync', withPage(async ({ page }) => {
    await mockApi(page);
    await page.route(`${API}/workspaces/w1/github`, (route) => route.fulfill({ json: { configured: true, installation, repositoryCount: 1 } }));
    await page.route(`${API}/workspaces/w1/repositories`, (route) => route.fulfill({ json: { data: [{ ...repo, issueCount: 0 }] } }));
    await page.route(`${API}/workspaces/w1/issues*`, (route) => route.fulfill({ json: { data: [] } }));
    await page.goto('/dashboard/issues');
    await expect(page.getByRole('heading', { name: 'No issues yet' })).toBeVisible();
  }), 30_000);
});

test('the sidebar lists every section, ERD included', withPage(async ({ page }) => {
  await mockApi(page);
  await page.goto('/dashboard/agents');
  const nav = page.getByRole('navigation', { name: 'Workspace', exact: true });
  for (const name of ['Agents', 'Repositories', 'Issues', 'Kanban board', 'Database ERD']) await expect(nav.getByRole('link', { name, exact: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Agents', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(nav.getByText('Soon')).toHaveCount(0);
  // Every section is ready, so the roadmap link is gone.
  await expect(nav.getByRole('link', { name: 'Roadmap' })).toHaveCount(0);
  await page.goto('/dashboard/erd');
  await expect(page.getByRole('heading', { name: 'No schemas yet' })).toBeVisible();
}), 30_000);
