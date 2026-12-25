import { describe, test } from 'bun:test';
import { expect, origin, withPage, type Page } from './lib';

/**
 * Interactive examples on the landing page (src/components/islands/landing).
 * They must work in English and Spanish, by mouse, keyboard and touch, without any request.
 */

/** Fails the test on any request that leaves the site (API, analytics, anything). */
function forbidNetwork(page: Page) {
  const outside: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (new URL(url).origin !== origin && !url.startsWith('data:') && !url.startsWith('blob:')) outside.push(url);
    if (url.startsWith(`${origin}/api/`)) outside.push(url);
  });
  return outside;
}

const hero = (page: Page) => page.locator('.ld-run');

describe('landing examples (English)', () => {
  test('hero run: approve finishes the run, nothing leaves the browser', withPage(async ({ page }) => {
    const outside = forbidNetwork(page);
    await page.goto('/');
    const run = hero(page);
    await run.scrollIntoViewIfNeeded();
    await expect(run.getByText('Example', { exact: true })).toBeVisible();
    await expect(run.getByRole('status')).toHaveText('Waiting for approval');

    await run.getByRole('button', { name: 'Approve' }).click();
    await expect(run.getByRole('status')).toHaveText('Succeeded', { timeout: 10_000 });
    await expect(run.locator('[data-step="post"]')).toHaveAttribute('data-status', 'SUCCEEDED');
    expect(outside).toEqual([]);
  }), 30_000);

  test('hero run: reject fails it, the not-a-bug branch skips the approval', withPage(async ({ page }) => {
    await page.goto('/');
    const run = hero(page);
    await run.scrollIntoViewIfNeeded();
    await run.getByRole('button', { name: 'Reject' }).click();
    await expect(run.getByRole('status')).toHaveText('Failed');
    await expect(run.locator('[data-step="post"]')).toHaveAttribute('data-status', 'PENDING');

    await run.getByRole('radio', { name: 'No' }).check();
    await run.getByRole('button', { name: 'Run the example' }).click();
    await expect(run.getByRole('status')).toHaveText('Succeeded', { timeout: 10_000 });
    await expect(run.locator('[data-step="approve"]')).toHaveAttribute('data-status', 'SKIPPED');
  }), 30_000);

  test('canvas: palette adds a step, keyboard draws an arrow, validation clears', withPage(async ({ page }) => {
    await page.goto('/');
    const canvas = page.locator('.ld-canvas');
    await canvas.scrollIntoViewIfNeeded();
    await canvas.getByRole('button', { name: 'Validate' }).click();
    await expect(canvas.getByText('UNREACHABLE_NODE')).toBeVisible();

    await canvas.getByRole('button', { name: 'Start', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(canvas.getByRole('status')).toHaveText('Now choose the step it leads to.');
    // After Validate the unreachable step is named "AI agent: has a problem".
    await canvas.getByRole('button', { name: /^AI agent(: has a problem)?$/ }).focus();
    await page.keyboard.press('Enter');
    await canvas.getByRole('button', { name: 'Validate' }).click();
    await expect(canvas.getByText('Valid graph', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Add to the example canvas: http' }).click();
    const http = canvas.locator('[data-step="http-4"]');
    await expect(http).toBeVisible();
    await http.focus();
    await page.keyboard.press('ArrowDown');
    await expect(http).toHaveAttribute('transform', 'translate(112 34)');
    await page.keyboard.press('Delete');
    await expect(http).toHaveCount(0);
  }), 30_000);

  test('canvas: a step can be dragged with the mouse', withPage(async ({ page }) => {
    await page.goto('/');
    const agent = page.locator('.ld-canvas [data-step="agent-1"]');
    await agent.scrollIntoViewIfNeeded();
    const before = await agent.getAttribute('transform');
    await agent.dragPointerBy(-90, -30);
    await expect(agent).not.toHaveAttribute('transform', before!);
  }), 30_000);

  test('stream: disconnect, then reconnect replays the missed events', withPage(async ({ page }) => {
    await page.goto('/');
    const stream = page.locator('.ld-stream');
    await stream.scrollIntoViewIfNeeded();
    await stream.getByRole('button', { name: 'Replay the run' }).click();
    await expect(stream.locator('ol li')).toHaveCount(2, { timeout: 5_000 });
    await stream.getByRole('button', { name: 'Disconnect' }).click();
    await expect(stream.getByText(/events waiting on the server/)).toBeVisible({ timeout: 5_000 });
    await stream.getByRole('button', { name: 'Reconnect' }).click();
    await expect(stream.getByRole('status')).toContainText('Reconnected with Last-Event-ID: 2.');
    await expect(stream.locator('li.replay').first()).toBeVisible();
  }), 30_000);

  test('versions: publishing adds a number, earlier runs keep theirs', withPage(async ({ page }) => {
    await page.goto('/');
    const versions = page.locator('.ld-versions');
    await versions.scrollIntoViewIfNeeded();
    await versions.getByRole('button', { name: 'Start run' }).click();
    await versions.getByRole('button', { name: 'Edit draft' }).click();
    await versions.getByRole('button', { name: 'Publish' }).click();
    // Not substring: "Same as version 4" and "Published version 4." also match.
    await expect(versions.getByText('Version 4', { exact: true })).toBeVisible();
    await expect(versions.getByText('Uses version 3', { exact: true })).toBeVisible();
  }), 30_000);

  test('resume: a restart repeats only the step in progress', withPage(async ({ page }) => {
    await page.goto('/');
    const resume = page.locator('.ld-resume');
    await resume.scrollIntoViewIfNeeded();
    await resume.getByRole('button', { name: 'Start run' }).click();
    await expect(resume.getByText('Running')).toBeVisible();
    await resume.getByRole('button', { name: 'Restart the worker' }).click();
    await expect(resume.getByText('Worker restarts')).toBeVisible();
    await expect(resume.getByRole('status')).toHaveText(/runs again|ran again/, { timeout: 15_000 });
  }), 30_000);

  test('decision and budget', withPage(async ({ page }) => {
    await page.goto('/');
    const decision = page.locator('.ld-decision');
    await decision.scrollIntoViewIfNeeded();
    await decision.getByRole('button', { name: 'Reject' }).click();
    await expect(decision.locator('.ld-decision-head code')).toHaveText('FAILED');
    await expect(decision.getByRole('button', { name: 'Approve' })).toBeDisabled();
    await expect(decision.getByRole('button', { name: 'Reset the example' })).toBeFocused();

    const budget = page.locator('.ld-budget');
    await budget.getByRole('button', { name: /Long prompt/ }).click();
    await budget.getByRole('button', { name: /Long prompt/ }).click();
    await expect(budget.getByText('BUDGET_EXCEEDED')).toBeVisible();
    await expect(budget.getByRole('meter')).toHaveAttribute('aria-valuetext', '$0.42 / $0.50');
  }), 30_000);

  test.skip('every example control is at least 44px tall (requires measured layout)', () => {});
});

describe('landing examples (Spanish)', () => {
  test('hero and canvas speak Spanish', withPage(async ({ page }) => {
    const outside = forbidNetwork(page);
    await page.goto('/es');
    const run = hero(page);
    await run.scrollIntoViewIfNeeded();
    await expect(run.getByText('Ejemplo', { exact: true })).toBeVisible();
    await expect(run.getByRole('status')).toHaveText('Esperando aprobación');
    await run.getByRole('button', { name: 'Aprobar' }).click();
    await expect(run.locator('[data-step="result"]')).toHaveAttribute('data-status', 'SUCCEEDED', { timeout: 10_000 });

    const canvas = page.locator('.ld-canvas');
    await canvas.scrollIntoViewIfNeeded();
    await canvas.getByRole('button', { name: 'Validar' }).click();
    await expect(canvas.getByText('Ningún otro paso llega aquí.', { exact: false })).toBeVisible();
    expect(outside).toEqual([]);
  }), 30_000);
});

describe('reduced motion', () => {
  test('the hero run jumps to its end without ticking', withPage(async ({ page }) => {
    await page.goto('/');
    const run = hero(page);
    await run.scrollIntoViewIfNeeded();
    await run.getByRole('button', { name: 'Approve' }).click();
    // No timer involved: the state is final right after the click.
    await expect(run.getByRole('status')).toHaveText('Succeeded', { timeout: 500 });
  }, { reducedMotion: true }), 30_000);
});

describe('touch', () => {
  test('tapping works on a phone', withPage(async ({ page }) => {
    await page.goto('/');
    const decision = page.locator('.ld-decision');
    await decision.scrollIntoViewIfNeeded();
    await decision.getByRole('button', { name: 'Approve' }).tap();
    await expect(decision.locator('.ld-decision-head code')).toHaveText('QUEUED');

    await page.getByRole('button', { name: 'Add to the example canvas: output' }).tap();
    await expect(page.locator('.ld-canvas [data-step="output-4"]')).toBeVisible();
  }), 30_000);
});

describe('without JavaScript', () => {
  test('the examples still read as content', withPage(async ({ page }) => {
    // Lightpanda's CDP cannot disable JavaScript. Serve the built HTML with
    // script tags removed to verify the same server-rendered content.
    await page.route(`${origin}/`, async (route) => {
      const html = await fetch(`${origin}/`).then((response) => response.text());
      return route.fulfill({ contentType: 'text/html', body: html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '') });
    });
    await page.goto('/');
    const run = hero(page);
    await expect(run.getByText('Waiting for approval')).toBeVisible();
    await expect(run.getByText('Summarize the issue')).toBeVisible();
    await expect(run.getByRole('button', { name: 'Approve' })).toBeDisabled();
    await expect(page.locator('.ld-stream li')).toHaveCount(16);
    await expect(page.locator('.ld-versions').getByText('Version 3')).toBeVisible();
    await expect(page.locator('.ld-resume').getByText('Resumes here')).toBeVisible();
    await expect(page.locator('.ld-canvas [data-step="agent-1"]')).toHaveCount(1);
  }), 30_000);
});
