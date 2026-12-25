import { describe, test } from 'bun:test';
import { expect, withPage, type Page } from './lib';
import { API, mockApi } from './mock-api';
import { board, card, mockAgent, version } from './fixtures';

const members = [
  { id: 'u1', email: 'ana@example.com', name: 'Ana', role: 'OWNER', joinedAt: '2026-12-01T00:00:00Z' },
  { id: 'u2', email: 'bo@example.com', name: null, role: 'MEMBER', joinedAt: '2026-12-02T00:00:00Z' },
  { id: 'u3', email: 'cy@example.com', name: null, role: 'OWNER', joinedAt: '2026-12-03T00:00:00Z' },
];
const invitation = (id: string, email: string, role = 'MEMBER') => ({
  id,
  email,
  role,
  status: 'PENDING',
  expiresAt: '2026-12-28T00:00:00Z',
  createdAt: '2026-12-21T00:00:00Z',
  invitedById: 'u1',
});

describe('invitations (FE1)', () => {
  test('the link shows where it leads before signing in', withPage(async ({ page }) => {
    await mockApi(page, { signedIn: false });
    let asked: unknown;
    await page.route(`${API}/invitations/preview`, (route) => {
      asked = route.request().postDataJSON();
      return route.fulfill({
        json: { workspace: { name: 'Globex', slug: 'globex' }, role: 'ADMIN', email: 'a**@example.com', status: 'PENDING', expiresAt: '2099-01-01T00:00:00Z', invitedBy: { name: 'Ana' } },
      });
    });
    await page.goto('/invite?token=tok_1234567890abcdef');
    await expect(page.getByRole('heading', { name: 'Join Globex' })).toBeVisible();
    await expect(page.getByText('a**@example.com')).toBeVisible();
    await expect(page.getByText('admin', { exact: true })).toBeVisible();
    await expect(page.getByText('Ana', { exact: true })).toBeVisible();
    expect(asked).toEqual({ token: 'tok_1234567890abcdef' });
  }), 30_000);

  test('an expired or unknown link says so without asking to sign in', withPage(async ({ page }) => {
    await mockApi(page, { signedIn: false });
    await page.route(`${API}/invitations/preview`, (route) =>
      route.fulfill({ json: { workspace: { name: 'Globex', slug: 'globex' }, role: 'MEMBER', email: 'a**@example.com', status: 'EXPIRED', expiresAt: '2026-01-01T00:00:00Z', invitedBy: null } }),
    );
    await page.goto('/es/invite?token=tok_1234567890abcdef');
    await expect(page.getByRole('alert')).toHaveText('Esta invitación caducó. Pide una nueva.');
    await expect(page.getByRole('link', { name: 'Inicia sesión para aceptar' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Ver mis invitaciones' }).click();
    expect(await page.evaluate(() => sessionStorage.getItem('pending_invitation'))).toBeNull();
  }), 30_000);
  test('signed out: the token waits in the tab, the person signs in and accepts', withPage(async ({ page }) => {
    const state = await mockApi(page, { signedIn: false });
    let accepted: unknown;
    await page.route(`${API}/invitations/accept`, (route) => {
      accepted = route.request().postDataJSON();
      return route.fulfill({ json: { id: 'w2', name: 'Globex', slug: 'globex', role: 'MEMBER' } });
    });
    await page.goto('/invite?token=tok_1234567890abcdef');
    await expect(page.getByRole('heading', { name: 'You’re invited to a workspace' })).toBeVisible();
    // The token leaves the address bar at once.
    await expect(page).toHaveURL(/\/invite$/);
    const signIn = page.getByRole('link', { name: 'Sign in to accept' });
    await expect(signIn).toHaveAttribute('href', '/auth/signin?next=%2Finvite');
    await signIn.click();

    await page.getByLabel('Email').fill('ana@example.com');
    await page.getByLabel('Password', { exact: true }).fill('correct horse');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/invite$/);
    expect(state.signedIn).toBe(true);
    await expect(page.getByText('Signed in as ana@example.com.')).toBeVisible();
    await page.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(page.getByRole('heading', { name: 'You joined Globex' })).toBeVisible();
    await expect(page.getByText('Your role is member.')).toBeVisible();
    expect(accepted).toEqual({ token: 'tok_1234567890abcdef' });

    await page.getByRole('button', { name: 'Open Globex' }).click();
    await expect(page).toHaveURL(/\/dashboard\/?$/);
    expect(await page.evaluate(() => [localStorage.getItem('workspace_id'), sessionStorage.getItem('pending_invitation')])).toEqual(['w2', null]);
  }), 30_000);

  test('another email: explains it and offers to switch account, keeping the invitation', withPage(async ({ page }) => {
    const state = await mockApi(page);
    await page.route(`${API}/invitations/accept`, (route) =>
      route.fulfill({ status: 403, json: { error: { code: 'INVITATION_EMAIL_MISMATCH', message: 'x' } } }),
    );
    await page.goto('/es/invite?token=tok_1234567890abcdef');
    await page.getByRole('button', { name: 'Aceptar invitación' }).click();
    await expect(page.getByRole('alert')).toHaveText('Esta invitación se envió a otro correo. Entra con esa cuenta.');
    await page.getByRole('button', { name: 'Entrar con otra cuenta' }).click();
    await expect(page).toHaveURL(/\/es\/auth\/signin\?next=%2Fes%2Finvite$/);
    expect(state.signedIn).toBe(false);
    expect(await page.evaluate(() => sessionStorage.getItem('pending_invitation'))).toBe('tok_1234567890abcdef');
  }), 30_000);

  test('a used link is dropped; without a token the person sees their invitations', withPage(async ({ page }) => {
    await mockApi(page);
    let accepted: unknown;
    await page.route(`${API}/invitations/accept`, (route) => {
      accepted = route.request().postDataJSON();
      return 'token' in (accepted as object)
        ? route.fulfill({ status: 400, json: { error: { code: 'INVALID_INVITATION' } } })
        : route.fulfill({ json: { id: 'w3', name: 'Initech', slug: 'initech', role: 'VIEWER' } });
    });
    await page.route(`${API}/invitations`, (route) =>
      route.fulfill({ json: { data: [{ ...invitation('i9', 'ana@example.com', 'VIEWER'), workspace: { id: 'w3', name: 'Initech', slug: 'initech' } }] } }),
    );
    await page.goto('/invite?token=tok_used_0000000000');
    await page.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(page.getByRole('alert')).toHaveText('This invitation is invalid, expired or already used. Ask for a new one.');
    expect(await page.evaluate(() => sessionStorage.getItem('pending_invitation'))).toBeNull();
    await page.getByRole('button', { name: 'See my invitations' }).click();
    await expect(page.getByRole('heading', { name: 'Your invitations' })).toBeVisible();
    await expect(page.getByText('As viewer · expires')).toBeVisible();
    await page.getByRole('button', { name: 'Accept', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'You joined Initech' })).toBeVisible();
    expect(accepted).toEqual({ invitationId: 'i9' });
  }), 30_000);
});

async function mockMembers(page: Page, role = 'OWNER') {
  await mockApi(page, { role });
  let list = [...members];
  let pending = [invitation('i1', 'old@example.com')];
  const sent: { method: string; url: string; body: unknown }[] = [];
  await page.route(`${API}/workspaces/w1/members`, (route) => route.fulfill({ json: { data: list } }));
  await page.route(`${API}/workspaces/w1/members/*`, (route) => {
    const request = route.request();
    const userId = request.url().split('/').pop()!;
    sent.push({ method: request.method(), url: request.url(), body: request.postDataJSON() });
    if (request.method() === 'DELETE') {
      if (userId === 'u3') return route.fulfill({ status: 409, json: { error: { code: 'LAST_OWNER' } } });
      list = list.filter((item) => item.id !== userId);
      return route.fulfill({ status: 204 });
    }
    const body = request.postDataJSON() as { role: string };
    list = list.map((item) => (item.id === userId ? { ...item, role: body.role } : item));
    return route.fulfill({ json: list.find((item) => item.id === userId) });
  });
  await page.route(`${API}/workspaces/w1/invitations`, (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { email: string; role: string };
      sent.push({ method: 'POST', url: route.request().url(), body });
      if (body.email === 'bo@example.com') return route.fulfill({ status: 409, json: { error: { code: 'ALREADY_MEMBER' } } });
      pending = [invitation('i2', body.email, body.role), ...pending];
      return route.fulfill({ status: 201, json: pending[0] });
    }
    return route.fulfill({ json: { data: pending } });
  });
  await page.route(`${API}/workspaces/w1/invitations/*`, (route) => {
    sent.push({ method: 'DELETE', url: route.request().url(), body: null });
    pending = pending.filter((item) => !route.request().url().endsWith(item.id));
    return route.fulfill({ status: 204 });
  });
  return sent;
}

describe('members (FE1)', () => {
  test('an owner invites, revokes, changes a role and sees the last-owner rule', withPage(async ({ page }) => {
    const sent = await mockMembers(page);
    await page.goto('/user/profiles');
    await expect(page.getByRole('heading', { level: 1, name: 'Members' })).toBeVisible();
    const people = page.getByRole('region', { name: 'People' });
    await expect(people.getByRole('row')).toHaveCount(4);

    await page.getByLabel('Email to invite').fill('bo@example.com');
    await page.getByRole('button', { name: 'Send invitation' }).click();
    await expect(page.getByText('That person is already a member of this workspace.')).toBeVisible();

    await page.getByLabel('Email to invite').fill('new@example.com');
    await page.getByLabel('Role', { exact: true }).selectOption('ADMIN');
    await page.getByRole('button', { name: 'Send invitation' }).click();
    await expect(page.getByText('Invitation sent to new@example.com. It expires in 7 days.')).toBeVisible();
    const pendingList = page.getByRole('region', { name: 'Pending invitations' });
    await expect(pendingList.getByRole('row', { name: /new@example.com/ })).toBeVisible();

    await pendingList.getByRole('button', { name: 'Revoke invitation to old@example.com' }).click();
    await pendingList.getByRole('button', { name: 'Revoke', exact: true }).click();
    await expect(pendingList.getByText('old@example.com')).toHaveCount(0);

    await page.getByLabel('Role of bo@example.com').selectOption('VIEWER');
    await expect(page.getByRole('status').filter({ hasText: 'bo@example.com is now viewer.' })).toBeAttached();

    await people.getByRole('button', { name: 'Remove cy@example.com' }).click();
    await people.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(page.getByText('The workspace needs at least one owner.')).toBeVisible();

    expect(sent.map((item) => `${item.method} ${item.url.replace(/.*\/api\/v1/, '')} ${JSON.stringify(item.body)}`)).toEqual([
      'POST /workspaces/w1/invitations {"email":"bo@example.com","role":"MEMBER"}',
      'POST /workspaces/w1/invitations {"email":"new@example.com","role":"ADMIN"}',
      'DELETE /workspaces/w1/invitations/i1 null',
      'PATCH /workspaces/w1/members/u2 {"role":"VIEWER"}',
      'DELETE /workspaces/w1/members/u3 null',
    ]);
  }), 30_000);

  test('an admin cannot touch owners nor offer the owner role', withPage(async ({ page }) => {
    await mockMembers(page, 'ADMIN');
    await page.goto('/user/profiles');
    await expect(page.getByLabel('Role of bo@example.com')).toBeVisible();
    await expect(page.getByLabel('Role of cy@example.com')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Remove cy@example.com' })).toHaveCount(0);
    await expect(page.getByLabel('Role', { exact: true }).locator('option')).toHaveText(['Admin', 'Member', 'Viewer']);
  }), 30_000);

  test('a member sees the list, no invitations, and can only leave', withPage(async ({ page }) => {
    await mockMembers(page, 'MEMBER');
    await page.goto('/user/profiles');
    await expect(page.getByRole('region', { name: 'People' }).getByRole('row')).toHaveCount(4);
    await expect(page.getByLabel('Email to invite')).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Pending invitations' })).toHaveCount(0);
    await expect(page.getByRole('main').getByRole('combobox')).toHaveCount(0);
  }), 30_000);
});

describe('agents phase 2 (FE2)', () => {
  async function mockLab(page: Page, role = 'OWNER') {
    await mockApi(page, { role });
    const { versions } = await mockAgent(page);
    versions.splice(0, versions.length, version(2, { model: 'openai/gpt-5', instructions: 'Summarize the issue.\nAdd labels.' }), version(1));
    let cases = [{ id: 'tc1', name: 'Bug report', input: 'The app crashes', expected: 'bug', createdAt: '2026-12-20T10:00:00Z' }];
    const sent: unknown[] = [];
    await page.route(`${API}/agents/a1/versions`, (route) => route.fulfill({ json: { data: versions } }));
    await page.route(`${API}/agents/a1/versions/1/restore`, (route) => {
      const restored = version(3, { note: 'Restaurada desde la versión 1', restoredFrom: 1 });
      versions.unshift(restored);
      return route.fulfill({ status: 201, json: restored });
    });
    await page.route(`${API}/agents/a1/test-cases`, (route) => {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON<Pick<(typeof cases)[number], 'name' | 'input' | 'expected'>>();
        sent.push(body);
        cases = [...cases, { id: 'tc2', createdAt: '2026-12-21T10:00:00Z', ...body }];
        return route.fulfill({ status: 201, json: cases.at(-1) });
      }
      return route.fulfill({ json: { data: cases } });
    });
    const result = (v: number, passed: boolean) => ({
      id: `r${v}`,
      testCaseId: 'tc1',
      name: 'Bug report',
      version: v,
      status: 'SUCCEEDED',
      input: 'The app crashes',
      output: passed ? 'Label: bug' : 'Label: question',
      error: null,
      passed,
      model: 'm',
      cost: 0.001,
      durationMs: 900,
      promptTokens: 1,
      completionTokens: 1,
    });
    const summary = (passed: boolean) => ({ total: 1, succeeded: 1, passed: passed ? 1 : 0, failed: passed ? 0 : 1, cost: 0.001, durationMs: 900 });
    // Background evaluations: POST answers 202 QUEUED, the first read says RUNNING, the next one has the result.
    const evaluations = new Map<string, { kind: string; reads: number; result: unknown }>();
    await page.route(`${API}/agents/a1/evaluations`, (route) => {
      if (route.request().method() !== 'POST') return route.fulfill({ json: { data: [] } });
      const body = route.request().postDataJSON();
      sent.push(body);
      const id = `e${evaluations.size + 1}`;
      const kind = body.kind === 'compare' ? 'COMPARE' : 'TEST_CASES';
      const outcome =
        kind === 'COMPARE'
          ? { a: { version: 1, summary: summary(false), data: [result(1, false)] }, b: { version: 2, summary: summary(true), data: [result(2, true)] } }
          : { version: 2, summary: summary(true), data: [result(2, true)] };
      evaluations.set(id, { kind, reads: 0, result: outcome });
      return route.fulfill({ status: 202, json: { id, agentId: 'a1', kind, status: 'QUEUED', error: null, attempts: 0, startedAt: null, finishedAt: null, createdAt: '2026-12-22T10:00:00Z' } });
    });
    await page.route(`${API}/agents/a1/evaluations/*`, (route) => {
      const id = new URL(route.request().url()).pathname.split('/').pop()!;
      const item = evaluations.get(id)!;
      item.reads++;
      const done = item.reads > 1;
      return route.fulfill({
        json: { id, agentId: 'a1', kind: item.kind, status: done ? 'SUCCEEDED' : 'RUNNING', error: null, attempts: 1, startedAt: '2026-12-22T10:00:01Z', finishedAt: done ? '2026-12-22T10:00:03Z' : null, createdAt: '2026-12-22T10:00:00Z', result: done ? item.result : null },
      });
    });
    await page.route(`${API}/agents/a1/test-runs*`, (route) => {
      const url = new URL(route.request().url());
      const all = [
        { ...result(2, true), testCaseName: 'Bug report', createdAt: '2026-12-21T11:00:00Z' },
        { ...result(1, false), testCaseName: null, createdAt: '2026-12-21T09:00:00Z' },
      ];
      const v = url.searchParams.get('version');
      return route.fulfill({ json: { data: v ? all.filter((item) => item.version === Number(v)) : all } });
    });
    await page.route(`${API}/agents/a1/agents-md*`, (route) => {
      const v = Number(new URL(route.request().url()).searchParams.get('version') ?? 2);
      return route.fulfill({ json: { version: v, filename: 'AGENTS.md', content: `# AGENTS.md\n\nVersion ${v}\nUse the tools.` } });
    });
    return sent;
  }

  test('add a case, run all cases, compare versions, restore and read the history', withPage(async ({ page }) => {
    const sent = await mockLab(page);
    await page.goto('/dashboard/agents?id=a1');
    const cases = page.getByRole('region', { name: 'Test cases' });
    await expect(cases.getByText('Expects: bug')).toBeVisible();

    await cases.getByText('Add a test case').click();
    await cases.getByLabel('Case name').fill('Question');
    await cases.getByLabel('Case input').fill('How do I log in?');
    await cases.getByRole('button', { name: 'Add case' }).click();
    await expect(cases.getByText('Case added.')).toBeVisible();
    await expect(cases.getByText('How do I log in?')).toBeVisible();

    await cases.getByRole('button', { name: 'Run all cases' }).click();
    await expect(cases.getByText('Label: bug', { exact: false })).toBeAttached();
    await expect(cases.getByText('Passed').first()).toBeVisible();

    const compare = page.getByRole('region', { name: 'Compare versions' });
    await expect(compare.getByRole('row', { name: /Model/ })).toContainText('openai/gpt-5');
    await expect(compare.getByText('+ Add labels.')).toBeVisible();
    await compare.getByRole('button', { name: 'Run test cases on both' }).click();
    await expect(compare.getByRole('row', { name: /Bug report/ })).toContainText('Didn’t pass');
    await expect(compare.getByRole('row', { name: /Bug report/ })).toContainText('Passed');

    const history = page.getByRole('region', { name: 'Test history' });
    await expect(history.getByRole('row')).toHaveCount(3);
    await history.getByLabel('Filter by version').selectOption('1');
    await expect(history.getByRole('row')).toHaveCount(2);
    await expect(history.getByText('Free input')).toBeVisible();

    const versionsRegion = page.getByRole('region', { name: 'Versions' });
    await versionsRegion.getByRole('button', { name: 'Restore version 1' }).click();
    await expect(versionsRegion.getByText('Version 1 restored as version 3.')).toBeVisible();
    await expect(versionsRegion.getByText('Restored from version 1')).toBeVisible();

    expect(sent).toEqual([
      { name: 'Question', input: 'How do I log in?', expected: null },
      { kind: 'test_cases', version: 2 },
      { kind: 'compare', versionA: 1, versionB: 2 },
    ]);
  }), 30_000);

  test('AGENTS.md for a repository: read it, confirm the diff and open a pull request', withPage(async ({ page }) => {
    await mockLab(page);
    await page.route(`${API}/workspaces/w1/repositories`, (route) =>
      route.fulfill({ json: { data: [{ id: 'r1', fullName: 'acme/api', private: true, defaultBranch: 'main', htmlUrl: 'https://github.com/acme/api', issueCount: 0 }] } }),
    );
    const sha = 'a'.repeat(40);
    const newSha = 'b'.repeat(40);
    await page.route(`${API}/agents/a1/agents-md/repository`, (route) =>
      route.fulfill({
        json: {
          version: 2,
          filename: 'AGENTS.md',
          repository: { id: 'r1', fullName: 'acme/api' },
          content: '# AGENTS.md\n\nStack: Astro\nRun: bun test',
          detected: { stack: ['Astro', 'TypeScript'], commands: { test: 'bun test' }, sources: ['package.json', 'bun.lock'] },
          existing: { sha },
          diff: '--- a/AGENTS.md\n+++ b/AGENTS.md\n@@ -1,2 +1,4 @@\n # AGENTS.md\n-Old rules\n+\n+Stack: Astro\n+Run: bun test',
          changed: true,
        },
      }),
    );
    const prs: unknown[] = [];
    await page.route(`${API}/agents/a1/agents-md/pull-request`, (route) => {
      const body = route.request().postDataJSON();
      prs.push(body);
      // The file changed on GitHub after the preview: the first try gets 409 with the new diff.
      if (body.expectedSha === sha) {
        return route.fulfill({ status: 409, json: { error: { code: 'AGENTS_MD_CHANGED', message: 'x', details: { existingSha: newSha, diff: '@@ -1 +1,3 @@\n-Someone else\n+Stack: Astro' } } } });
      }
      return route.fulfill({ status: 201, json: { status: 'opened', redacted: false, branch: 'intelligence/agents-md-1', pullRequest: { number: 7, url: 'https://github.com/acme/api/pull/7' } } });
    });
    await page.goto('/dashboard/agents?id=a1');
    const region = page.getByRole('region', { name: 'AGENTS.md for a repository' });
    await region.getByRole('button', { name: 'Read repository' }).click();
    await expect(region.getByText('Astro, TypeScript')).toBeVisible();
    await expect(region.getByText('- Old rules')).toBeVisible();
    await region.getByRole('button', { name: 'Confirm and open pull request' }).click();
    await expect(region.getByRole('alert')).toContainText('The AGENTS.md in the repository changed.');
    await expect(region.getByText('- Someone else')).toBeVisible();
    await region.getByRole('button', { name: 'Confirm and open pull request' }).click();
    await expect(region.getByText('Pull request #7 opened on intelligence/agents-md-1.')).toBeVisible();
    await expect(region.getByRole('link', { name: /Open on GitHub/ })).toHaveAttribute('href', 'https://github.com/acme/api/pull/7');
    expect(prs).toEqual([
      { repositoryId: 'r1', version: 2, expectedSha: sha },
      { repositoryId: 'r1', version: 2, expectedSha: newSha },
    ]);
  }), 30_000);

  test('AGENTS.md: edit, compare with a local file and download', withPage(async ({ page }) => {
    await mockLab(page);
    await page.goto('/dashboard/agents?id=a1');
    const md = page.getByRole('region', { name: 'AGENTS.md' });
    const editor = md.getByLabel('Content');
    await expect(editor).toHaveValue(/Version 2/);
    await editor.fill('# AGENTS.md\n\nVersion 2\nUse the tools.\nNever push to main.');
    await md.getByLabel('Your current AGENTS.md').setInputFiles({ name: 'AGENTS.md', mimeType: 'text/markdown', buffer: Buffer.from('# AGENTS.md\n\nOld rules\nUse the tools.') });
    await expect(md.getByText('2 lines added, 1 removed')).toBeVisible();
    await expect(md.getByText('- Old rules')).toBeVisible();
    await page.captureDownloads();
    await md.getByRole('button', { name: 'Download AGENTS.md' }).click();
    const file = await page.readDownload();
    expect(file.name).toBe('AGENTS.md');
    expect(file.content).toContain('Never push to main.');

    await md.getByLabel('Version for AGENTS.md').selectOption('1');
    await expect(editor).toHaveValue(/Version 1/);
  }), 30_000);

  test('a viewer reads cases and history but runs and restores nothing', withPage(async ({ page }) => {
    await mockLab(page, 'VIEWER');
    await page.goto('/dashboard/agents?id=a1');
    await expect(page.getByRole('region', { name: 'Test cases' }).getByText('Bug report')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run all cases' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Restore version/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Run test cases on both' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Test history' }).getByRole('row')).toHaveCount(3);
  }), 30_000);
});

describe('kanban phase 2 (FE3)', () => {
  async function mockBoard(page: Page, role = 'OWNER') {
    await mockApi(page, { role });
    let cards = [
      card('k1', 'c1', { title: 'First', position: 0 }),
      card('k2', 'c1', { title: 'Second', position: 1 }),
      card('k3', 'c2', { title: 'Third', position: 0, commentCount: 1, assigneeAgentId: 'a1', dueAt: '2026-01-02T12:00:00Z' }),
    ];
    let seq = 3;
    const state = { cards: () => cards, set: (next: typeof cards) => (cards = next), loads: 0, streams: [] as (string | null)[], sent: [] as unknown[] };
    await page.route(`${API}/boards/b1`, (route) => {
      state.loads++;
      return route.fulfill({ json: { ...board(cards), lastEventSeq: seq } });
    });
    await page.route(`${API}/workspaces/w1/members`, (route) => route.fulfill({ json: { data: members } }));
    await page.route(`${API}/workspaces/w1/agents`, (route) =>
      route.fulfill({ json: { data: [{ id: 'a1', projectId: null, name: 'Triage bot', description: null, updatedAt: '', latestVersion: null }] } }),
    );
    await page.route(`${API}/boards/b1/stream`, (route) => {
      state.streams.push(route.request().headers()['last-event-id'] ?? null);
      // Holds the connection a little, then ends it: the client reconnects from the last id.
      return route.fulfill({ status: 200, contentType: 'text/event-stream', body: ': connected\n\n' });
    });
    await page.route(`${API}/boards/b1/cards/*/move`, (route) => {
      const body = route.request().postDataJSON() as { columnId: string; position: number; version: number };
      state.sent.push(body);
      const id = route.request().url().split('/').at(-2);
      const moving = cards.find((item) => item.id === id)!;
      const target = cards.filter((item) => item.columnId === body.columnId && item.id !== id).sort((a, b) => a.position - b.position);
      target.splice(body.position, 0, { ...moving, columnId: body.columnId });
      const others = cards.filter((item) => item.columnId !== body.columnId && item.id !== id);
      cards = [...others, ...target.map((item, position) => ({ ...item, position, version: item.id === id ? item.version + 1 : item.version }))];
      seq++;
      return route.fulfill({ json: cards.find((item) => item.id === id) });
    });
    await page.route(`${API}/boards/b1/cards/*/comments`, (route) => {
      if (route.request().method() === 'POST') {
        state.sent.push(route.request().postDataJSON());
        return route.fulfill({ status: 201, json: { id: 'cm2', cardId: 'k3', authorId: 'u1', authorType: 'USER', body: 'On it', createdAt: '2026-12-21T12:00:00Z' } });
      }
      return route.fulfill({
        json: { data: [{ id: 'cm1', cardId: 'k3', authorId: 'a1', authorType: 'AGENT', body: 'Labelled as bug.', createdAt: '2026-12-21T10:00:00Z' }] },
      });
    });
    return state;
  }

  test('drag a card onto another card and to an empty column end', withPage(async ({ page }) => {
    const state = await mockBoard(page);
    await page.goto('/dashboard/kanban?id=b1');
    const todo = page.getByRole('region', { name: /To do/ });
    const doing = page.getByRole('region', { name: /In progress/ });
    // The stream opens with the token and resumes from the board's last event.
    await expect.poll(() => state.streams[0]).toBe('3');

    await todo.locator('li', { hasText: 'Second' }).dragTo(todo.locator('li', { hasText: 'First' }));
    await expect(page.getByRole('status').filter({ hasText: 'Moved to To do.' })).toBeVisible();
    await expect(todo.getByRole('heading', { level: 3 })).toHaveText(['Second', 'First']);

    await todo.locator('li', { hasText: 'First' }).dragTo(page.getByRole('region', { name: /Done/ }));
    await expect(page.getByRole('region', { name: /Done/ }).getByRole('heading', { name: 'First' })).toBeVisible();
    await expect(doing.getByRole('heading', { name: 'Third' })).toBeVisible();
    expect(state.sent).toEqual([
      { columnId: 'c1', position: 0, version: 1 },
      // First only changed position because Second moved; its version is still 1.
      { columnId: 'c3', position: 0, version: 1 },
    ]);
  }), 30_000);

  test('a change made elsewhere arrives through the stream without a page reload', withPage(async ({ page }) => {
    const state = await mockBoard(page);
    await page.route(`${API}/boards/b1/stream`, (route) => {
      state.streams.push(route.request().headers()['last-event-id'] ?? null);
      if (state.streams.length === 1) {
        // An agent created a card: the event arrives, then the client reloads the board.
        state.set([...state.cards(), card('k9', 'c3', { title: 'Opened by the agent', updatedByType: 'AGENT' })]);
        return route.fulfill({ status: 200, contentType: 'text/event-stream', body: 'id: 4\nevent: card.created\ndata: {"seq":4}\n\n' });
      }
      return route.fulfill({ status: 200, contentType: 'text/event-stream', body: '' });
    });
    await page.goto('/dashboard/kanban?id=b1');
    await expect(page.getByRole('region', { name: /Done/ }).getByRole('heading', { name: 'Opened by the agent' })).toBeVisible();
    // The reconnect resumes after the event it already applied.
    await expect.poll(() => state.streams[1], { timeout: 5000 }).toBe('4');
  }), 30_000);

  test('card details: assignee, due date, labels, links, comments and the conflict notice', withPage(async ({ page }) => {
    const state = await mockBoard(page);
    let saved: Record<string, unknown> | undefined;
    await page.route(`${API}/boards/b1/cards/k3`, (route) => {
      saved = route.request().postDataJSON();
      if (saved!.version === 1) {
        // Someone else saved version 2 a moment before.
        state.set(state.cards().map((item) => (item.id === 'k3' ? { ...item, version: 2, title: 'Third (edited)' } : item)));
        return route.fulfill({ status: 409, json: { error: { code: 'CARD_CONFLICT' } } });
      }
      state.set(state.cards().map((item) => (item.id === 'k3' ? { ...item, version: 3 } : item)));
      return route.fulfill({ json: state.cards().find((item) => item.id === 'k3') });
    });
    await page.goto('/dashboard/kanban?id=b1');
    const third = page.locator('li.kb-card', { hasText: 'Third' });
    await expect(third).toContainText('Triage bot');
    await expect(third).toContainText('Overdue since');
    await expect(third).toContainText('1 comment');

    await third.getByRole('button', { name: 'Edit Third' }).click();
    const dialog = page.getByRole('dialog', { name: 'Edit card' });
    await expect(dialog.getByText('Labelled as bug.')).toBeVisible();
    await expect(dialog.getByLabel('Assignee')).toHaveValue('agent:a1');
    await dialog.getByLabel('Add a comment').fill('On it');
    await dialog.getByRole('button', { name: 'Post comment' }).click();
    await expect.poll(() => state.sent).toContainEqual({ body: 'On it' });

    await dialog.getByLabel('Assignee').selectOption('user:u2');
    await dialog.getByLabel('Due date (optional)').fill('2027-01-15');
    await dialog.getByLabel('Labels (comma separated)').fill('bug, ui, bug');
    await dialog.getByLabel('Link URL').fill('https://github.com/acme/api/pull/9');
    await dialog.getByLabel('Link type').selectOption('pull_request');
    await dialog.getByRole('button', { name: 'Add link' }).click();
    await dialog.getByRole('button', { name: 'Save card' }).click();
    // Someone saved first: the person is told and keeps their edits until they load the latest.
    await expect(dialog.getByRole('alert')).toContainText('Someone else changed this card while you had it open.');
    await expect(dialog.getByLabel('Labels (comma separated)')).toHaveValue('bug, ui, bug');
    expect(saved).toMatchObject({ version: 1, assigneeUserId: 'u2', assigneeAgentId: null, labels: ['bug', 'ui'], links: [{ type: 'pull_request', url: 'https://github.com/acme/api/pull/9' }] });
    expect(String(saved!.dueAt)).toMatch(/^2027-01-1[45]T/);

    await dialog.getByRole('button', { name: 'Load latest' }).click();
    await expect(dialog.getByLabel('Title')).toHaveValue('Third (edited)');
    await dialog.getByRole('button', { name: 'Save card' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('status').filter({ hasText: 'Card saved.' })).toBeVisible();
    expect(saved).toMatchObject({ version: 2 });
  }), 30_000);

  test('a viewer opens a card read-only and cannot drag or comment', withPage(async ({ page }) => {
    await mockBoard(page, 'VIEWER');
    await page.goto('/dashboard/kanban?id=b1');
    await expect(page.locator('li.kb-card[draggable="true"]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Open Third' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Labelled as bug.')).toBeVisible();
    await expect(dialog.getByLabel('Title')).toBeDisabled();
    await expect(dialog.getByRole('button', { name: 'Save card' })).toHaveCount(0);
    await expect(dialog.getByLabel('Add a comment')).toHaveCount(0);
  }), 30_000);
});
