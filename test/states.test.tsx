import { beforeEach, describe, expect, it } from '@jest/globals';
import { render } from 'preact';
import { appI18n } from '../src/i18n/app';
import { firstRunProgress } from '../src/lib/onboarding';
import type { WorkflowSummary } from '../src/lib/api';
import { LoadState } from '../src/components/islands/app/ui';

const workflow = (id: string, latestVersion: number | null, updatedAt: string): WorkflowSummary => ({
  id,
  projectId: 'p1',
  name: id,
  description: null,
  latestVersion,
  updatedAt,
});

describe('first run progress', () => {
  it('starts by creating a workflow', () => {
    expect(firstRunProgress([])).toEqual({ step: 'create', workflowId: null, done: [] });
  });

  it('publishes the newest draft', () => {
    const progress = firstRunProgress([
      workflow('old', null, '2026-12-01T00:00:00Z'),
      workflow('new', null, '2026-12-10T00:00:00Z'),
    ]);
    expect(progress).toEqual({ step: 'publish', workflowId: 'new', done: ['create'] });
  });

  it('runs a published workflow, even when a newer draft exists', () => {
    const progress = firstRunProgress([
      workflow('draft', null, '2026-12-10T00:00:00Z'),
      workflow('published', 2, '2026-12-01T00:00:00Z'),
    ]);
    expect(progress).toEqual({ step: 'run', workflowId: 'published', done: ['create', 'publish'] });
  });
});

describe('section states', () => {
  let container: HTMLDivElement;
  const i18n = appI18n('en');
  const reload = async () => {};

  beforeEach(() => {
    document.body.innerHTML = '';
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  const show = (state: { data: string | undefined; error: unknown }) =>
    render(
      <LoadState i18n={i18n} state={{ ...state, reload }}>
        {(data) => <p>{data}</p>}
      </LoadState>,
      container,
    );

  it('shows loading, then the first failure with a retry', () => {
    show({ data: undefined, error: undefined });
    expect(container.querySelector('[role="status"]')?.textContent).toContain('Loading…');

    show({ data: undefined, error: { status: 500 } });
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Couldn’t load this section.');
    expect(container.querySelector('button')?.textContent).toBe('Try again');
  });

  it('keeps the previous data when a refresh fails', () => {
    show({ data: 'Previous rows', error: { status: 503 } });
    expect(container.textContent).toContain('Previous rows');
    expect(container.textContent).toContain('Couldn’t refresh. Showing previous data.');
  });

  it('does not offer a retry for a permission error', () => {
    show({ data: undefined, error: { status: 403, code: 'FORBIDDEN' } });
    expect(container.textContent).toContain('You don’t have access to this action.');
    expect(container.querySelector('button')).toBeNull();
  });
});
