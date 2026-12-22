import { useEffect, useState } from 'preact/hooks';
import { ArrowLeft } from 'lucide-preact';
import type { AppI18n, LangProps } from '../../../i18n/app';
import { api, type RunStep, type RunSummary } from '../../../lib/api';
import { Decision } from './approvals';
import { NODE_LABELS } from './node-types';
import {
  Empty,
  ErrorNote,
  Loading,
  LoadStatus,
  NoResults,
  PageHead,
  Status,
  WithWorkspace,
  formatCost,
  formatDate,
  formatDuration,
  useAction,
  useLoad,
  type Ready,
} from './ui';

const FINISHED = ['SUCCEEDED', 'FAILED', 'CANCELLED'];

export function RunTable({ i18n, runs }: { i18n: AppI18n; runs: RunSummary[] }) {
  const { t, l, lang } = i18n;
  return (
    <div class="ap-table-wrap">
      <table class="ap-table">
        <thead>
          <tr>
            <th scope="col">{t('Workflow')}</th>
            <th scope="col">{t('Status')}</th>
            <th scope="col">{t('Created')}</th>
            <th scope="col">{t('Duration')}</th>
            <th scope="col" class="num">
              {t('Cost')}
            </th>
          </tr>
        </thead>
        <tbody>
          {runs.map((run) => (
            <tr key={run.id}>
              <th scope="row">
                <a href={l(`/dashboard/runs?id=${run.id}`)}>{run.workflow.name}</a>
                <small>v{run.workflow.version}</small>
              </th>
              <td data-label={t('Status')}>
                <Status value={run.status} t={t} />
              </td>
              <td data-label={t('Created')}>{formatDate(run.createdAt, lang)}</td>
              <td data-label={t('Duration')}>{formatDuration(run.startedAt, run.finishedAt)}</td>
              <td class="num" data-label={t('Cost')}>{formatCost(run.cost)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const PAGE = 25;
const MAX_PAGE = 100;

/** Reads the newest `count` runs, following the cursor past the largest page. */
async function loadRuns(workspaceId: string, status: string, count: number) {
  const runs: RunSummary[] = [];
  let cursor: string | undefined;
  do {
    const limit = Math.min(MAX_PAGE, count - runs.length);
    const page = await api.runs(workspaceId, { limit, status, ...(cursor ? { cursor } : {}) });
    runs.push(...page.data);
    cursor = page.nextCursor ?? undefined;
  } while (cursor && runs.length < count);
  return { runs, hasMore: cursor !== undefined };
}

function RunList({ i18n, workspace }: Ready) {
  const { t, l } = i18n;
  const [status, setStatus] = useState('');
  const [count, setCount] = useState(PAGE);
  const { data, error, reload } = useLoad(
    () => loadRuns(workspace.id, status, count),
    [workspace.id, status],
    count <= MAX_PAGE ? 8_000 : 0, // A long list takes several requests, so it stops refreshing.
  );
  // Keeps the current rows on screen while the longer list loads.
  useEffect(() => {
    if (count > PAGE) void reload();
  }, [count]);
  const filters = [
    ['', t('All')],
    ['RUNNING', t('Running')],
    ['WAITING_APPROVAL', t('Waiting for approval')],
    ['SUCCEEDED', t('Succeeded')],
    ['FAILED', t('Failed')],
  ] as const;

  return (
    <>
      <PageHead title={t('Runs')} sub={t('Every execution, with its steps, cost and result.')}>
        <a href={l('/dashboard/workflows')} class="btn btn-accent">
          {t('Run a workflow')}
        </a>
      </PageHead>
      <div class="ap-filters" role="group" aria-label={t('Filter by status')}>
        {filters.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={status === value} onClick={() => {
              setStatus(value);
              setCount(PAGE);
            }}>
            {label}
          </button>
        ))}
      </div>
      <LoadStatus i18n={i18n} state={{ data, error, reload }} />
      {data?.runs.length === 0 &&
        (status ? (
          <NoResults t={t} clear={() => setStatus('')} />
        ) : (
          <Empty title={t('No runs yet')}>
            <p>{t('Open a published workflow and choose Run.')}</p>
          </Empty>
        ))}
      {data && data.runs.length > 0 && <RunTable i18n={i18n} runs={data.runs} />}
      {data?.hasMore && (
        <button type="button" class="btn btn-ghost ap-more" onClick={() => setCount(count + PAGE)}>
          {t('Show more')}
        </button>
      )}
    </>
  );
}

const show = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value, null, 2));

function Data({ label, value, open = false }: { label: string; value: unknown; open?: boolean }) {
  if (value === null || value === undefined) return null;
  return (
    <details class="ap-data" open={open}>
      <summary>{label}</summary>
      <pre tabIndex={0}>{show(value)}</pre>
    </details>
  );
}

function RunDetail({ i18n, workspace, id }: Ready & { id: string }) {
  const { t, l, lang } = i18n;
  const [live, setLive] = useState(true);
  const { data: run, error, reload } = useLoad(() => api.run(id), [id], live ? 3_000 : 0);
  const cancel = useAction(i18n);
  const finished = run ? FINISHED.includes(run.status) : false;
  useEffect(() => setLive(!finished), [finished]);

  if (!run) {
    return error ? <ErrorNote i18n={i18n} error={error} retry={() => void reload()} /> : <Loading t={t} />;
  }

  const canEdit = workspace.role !== 'VIEWER';
  const attempts = new Map<string, RunStep>();
  for (const step of run.steps) {
    const known = attempts.get(step.nodeId);
    if (!known || step.attempt > known.attempt) attempts.set(step.nodeId, step);
  }
  // Steps in the order they ran; the ones that have not started go last.
  const startedAt = (nodeId: string) => Date.parse(attempts.get(nodeId)?.startedAt ?? '') || Infinity;
  const nodes = [...run.nodes].sort((a, b) => {
    const [first, second] = [startedAt(a.id), startedAt(b.id)];
    return first === second ? 0 : first - second;
  });
  const budget = run.budget === null ? t('No limit') : formatCost(run.budget);

  return (
    <>
      <a class="ap-back" href={l('/dashboard/runs')}>
        <ArrowLeft size={15} /> {t('All runs')}
      </a>
      <PageHead title={run.workflow.name}>
        {!finished && canEdit && (
          <button
            type="button"
            class="btn btn-ghost"
            disabled={cancel.busy}
            onClick={() => void cancel.run(() => api.cancelRun(id)).then(reload)}
          >
            {t('Cancel run')}
          </button>
        )}
        <a class="btn btn-ghost" href={l(`/dashboard/workflows?id=${run.workflow.id}`)}>
          {t('Open workflow')}
        </a>
      </PageHead>
      {cancel.error && <ErrorNote i18n={i18n} error={cancel.error} />}
      {error !== undefined && <ErrorNote i18n={i18n} error={error} retry={() => void reload()} />}

      <dl class="ap-facts" aria-live="polite">
        <div>
          <dt>{t('Status')}</dt>
          <dd>
            <Status value={run.status} t={t} />
          </dd>
        </div>
        <div>
          <dt>{t('Version')}</dt>
          <dd>{run.workflow.version}</dd>
        </div>
        <div>
          <dt>{t('Created')}</dt>
          <dd>{formatDate(run.createdAt, lang)}</dd>
        </div>
        <div>
          <dt>{t('Duration')}</dt>
          <dd>{formatDuration(run.startedAt, run.finishedAt)}</dd>
        </div>
        <div>
          <dt>{t('Cost / budget')}</dt>
          <dd>
            {formatCost(run.cost)} / {budget}
          </dd>
        </div>
      </dl>

      {run.status === 'QUEUED' && <p class="ap-note">{t('The run is queued. It starts when a worker picks it up.')}</p>}
      {run.error && (
        <ErrorNote i18n={i18n} error={run.error.message ?? run.error.code ?? t('The run failed.')} />
      )}

      <section class="ap-section">
        <h2>{t('Steps')}</h2>
        <ol class="ap-steps">
          {nodes.map((node) => {
            const step = attempts.get(node.id);
            const approval = step && run.approvals.find((item) => item.stepId === step.id && item.status === 'PENDING');
            return (
              <li key={node.id}>
                <div class="ap-step-row">
                  <strong>{node.label ?? t(NODE_LABELS[node.type])}</strong>
                  <span>
                    <span class="ap-pill">{t(NODE_LABELS[node.type])}</span>
                  </span>
                  <Status value={approval ? 'WAITING_APPROVAL' : (step?.status ?? 'PENDING')} t={t} />
                  <span class="ap-step-time">{step ? formatDuration(step.startedAt, step.finishedAt) : ''}</span>
                </div>
                {step && step.attempt > 1 && <p class="ap-meta">{t('Attempt {n}', { n: step.attempt })}</p>}
                {step?.error && <p class="ap-step-error">{step.error.message ?? step.error.code}</p>}
                {approval && (
                  <>
                    <p class="ap-approval-message">{step?.input?.message}</p>
                    {canEdit && <Decision i18n={i18n} approvalId={approval.id} onChange={reload} />}
                  </>
                )}
                <Data label={t('Result')} value={step?.output} />
              </li>
            );
          })}
        </ol>
      </section>

      <section class="ap-section">
        <h2>{t('Data')}</h2>
        <div class="ap-data-card">
          <Data label={t('Final result')} value={run.output} open />
          <Data label={t('Input')} value={run.input} />
          <details class="ap-data">
            <summary>{t('Events')}</summary>
            <ol class="ap-events">
              {[...run.events]
                .sort((a, b) => a.seq - b.seq)
                .map((event) => (
                  <li key={event.id}>
                    <code>{event.type}</code> <time>{formatDate(event.createdAt, lang)}</time>
                  </li>
                ))}
            </ol>
          </details>
        </div>
      </section>
    </>
  );
}

export default function RunsView({ lang }: LangProps) {
  return (
    <WithWorkspace lang={lang}>
      {(ready) => {
        const id = new URLSearchParams(window.location.search).get('id');
        return id ? <RunDetail {...ready} id={id} /> : <RunList {...ready} />;
      }}
    </WithWorkspace>
  );
}
