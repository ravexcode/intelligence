import { useEffect, useState } from 'preact/hooks';
import { ArrowLeft, RotateCcw } from 'lucide-preact';
import type { AppI18n, LangProps } from '../../../i18n/app';
import { api, errorTextMessage, type ApiError, type RunQuery, type RunStep, type RunSummary } from '../../../lib/api';
import { openEventStream, type StreamStatus } from '../../../lib/stream';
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
/** The server retries only these (`POST /runs/:id/retry`). */
export const RETRYABLE = ['FAILED', 'CANCELLED'];
/** Retrying needs MEMBER or above, like starting a run. */
export const canRetry = (role: string, status: string) => role !== 'VIEWER' && RETRYABLE.includes(status);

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
                {run.retryOfId && <span class="ap-pill">{t('Retry')}</span>}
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
async function loadRuns(workspaceId: string, filter: Omit<RunQuery, 'limit' | 'cursor'>, count: number) {
  const runs: RunSummary[] = [];
  let cursor: string | undefined;
  do {
    const limit = Math.min(MAX_PAGE, count - runs.length);
    const page = await api.runs(workspaceId, { limit, ...filter, ...(cursor ? { cursor } : {}) });
    runs.push(...page.data);
    cursor = page.nextCursor ?? undefined;
  } while (cursor && runs.length < count);
  return { runs, hasMore: cursor !== undefined };
}

/**
 * Queue jobs that used up their attempts (RUN-8). Owners and admins only, read
 * on demand: the reason can carry internal details and the list scans Redis.
 */
function FailedJobs({ i18n, workspaceId }: { i18n: AppI18n; workspaceId: string }) {
  const { t, l, lang } = i18n;
  const [open, setOpen] = useState(false);
  const jobs = useLoad(() => (open ? api.failedJobs(workspaceId).then(({ data }) => data) : Promise.resolve(null)), [workspaceId, open]);
  const unavailable = (jobs.error as ApiError | undefined)?.code === 'QUEUE_UNAVAILABLE';
  return (
    <details class="ap-data ap-failed-jobs" onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}>
      <summary>{t('Failed queue jobs')}</summary>
      {open && (
        <>
          <p class="ap-hint">{t('Runs whose job ran out of attempts in the queue. Retry the run to start it again.')}</p>
          {unavailable ? (
            <p class="ap-none">{t('This server has no run queue, so there are no queue jobs to show.')}</p>
          ) : jobs.error ? (
            <ErrorNote i18n={i18n} error={jobs.error} retry={() => void jobs.reload()} />
          ) : !jobs.data ? (
            <Loading t={t} />
          ) : jobs.data.length === 0 ? (
            <p class="ap-none">{t('No failed jobs.')}</p>
          ) : (
            <ul class="ap-events">
              {jobs.data.map((job) => (
                <li key={`${job.queue}/${job.jobId}`}>
                  {job.runId ? <a href={l(`/dashboard/runs?id=${job.runId}`)}>{t('Run {id}', { id: job.runId.slice(0, 8) })}</a> : <code>{job.jobId}</code>}{' '}
                  <span class="ap-hint">
                    {t('{count} attempts', { count: job.attemptsMade })}
                    {job.failedAt && <> · {formatDate(job.failedAt, lang)}</>}
                  </span>
                  {job.failedReason && <p class="ap-step-error">{job.failedReason}</p>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </details>
  );
}

function RunList({ i18n, workspace }: Ready) {
  const { t, l } = i18n;
  const [status, setStatus] = useState('');
  const [count, setCount] = useState(PAGE);
  // `?version=` comes from "Runs of this version" on a run.
  const [version, setVersion] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('version');
    return id ? { id, label: params.get('v') ?? '' } : null;
  });
  const { data, error, reload } = useLoad(
    () => loadRuns(workspace.id, { status, ...(version ? { versionId: version.id } : {}) }, count),
    [workspace.id, status, version?.id],
    count <= MAX_PAGE ? 8_000 : 0, // A long list takes several requests, so it stops refreshing.
  );
  const clearVersion = () => {
    setVersion(null);
    history.replaceState(null, '', l('/dashboard/runs'));
  };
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
      {version && (
        <p class="ap-meta ap-filter-note">
          <span>{version.label ? t('Only runs of version {version}', { version: version.label }) : t('Only runs of one version')}</span>
          <button type="button" class="btn btn-quiet btn-sm" onClick={clearVersion}>
            {t('Show all versions')}
          </button>
        </p>
      )}
      <LoadStatus i18n={i18n} state={{ data, error, reload }} />
      {data?.runs.length === 0 &&
        (status || version ? (
          <NoResults
            t={t}
            clear={() => {
              setStatus('');
              clearVersion();
            }}
          />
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
      {(workspace.role === 'OWNER' || workspace.role === 'ADMIN') && <FailedJobs i18n={i18n} workspaceId={workspace.id} />}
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
  // While the event stream is open, polling only backs it up.
  const [stream, setStream] = useState<StreamStatus>('stopped');
  const { data: run, error, reload } = useLoad(() => api.run(id), [id], live ? (stream === 'live' ? 15_000 : 3_000) : 0);
  const cancel = useAction(i18n);
  const retry = useAction(i18n);
  const finished = run ? FINISHED.includes(run.status) : false;
  useEffect(() => setLive(!finished), [finished]);
  const loaded = run !== undefined;
  useEffect(() => {
    if (!loaded || finished) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Events say something changed; the run read has the full picture. Bursts are read once.
    const close = openEventStream(api.runStreamPath(id), {
      // Skip the events the first read already has.
      lastEventId: Math.max(0, ...(run?.events.map((event) => event.seq) ?? [])),
      onEvent: () => {
        clearTimeout(timer);
        timer = setTimeout(() => void reload(), 300);
      },
      onStatus: setStream,
    });
    return () => {
      clearTimeout(timer);
      close();
    };
  }, [id, loaded, finished]);

  if (!run) {
    return error ? <ErrorNote i18n={i18n} error={error} retry={() => void reload()} /> : <Loading t={t} />;
  }

  const canEdit = workspace.role !== 'VIEWER';
  const retryRun = () =>
    void retry.run(async () => {
      const { runId } = await api.retryRun(id);
      // The retry is a new run; the original stays as it was.
      window.location.assign(l(`/dashboard/runs?id=${runId}`));
    });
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
        {canRetry(workspace.role, run.status) && (
          <button type="button" class="btn btn-accent" disabled={retry.busy} onClick={retryRun}>
            <RotateCcw size={15} /> {retry.busy ? t('Retrying…') : t('Retry run')}
          </button>
        )}
        <a class="btn btn-ghost" href={l(`/dashboard/workflows?id=${run.workflow.id}`)}>
          {t('Open workflow')}
        </a>
      </PageHead>
      {cancel.error && <ErrorNote i18n={i18n} error={cancel.error} />}
      {retry.error && <ErrorNote i18n={i18n} error={retry.error} />}
      {error !== undefined && <ErrorNote i18n={i18n} error={error} retry={() => void reload()} />}
      {run.retryOfId && (
        <p class="ap-note">
          {t('This run retries an earlier one.')} <a href={l(`/dashboard/runs?id=${run.retryOfId}`)}>{t('Open the original run')}</a>
        </p>
      )}
      {run.parentRunId && (
        <p class="ap-note">
          {t('This run is a subworkflow of another run.')} <a href={l(`/dashboard/runs?id=${run.parentRunId}`)}>{t('Open the parent run')}</a>
        </p>
      )}

      <dl class="ap-facts" aria-live="polite">
        <div>
          <dt>{t('Status')}</dt>
          <dd>
            <Status value={run.status} t={t} />
          </dd>
        </div>
        <div>
          <dt>{t('Version')}</dt>
          <dd>
            {run.workflowVersionId ? (
              <a href={l(`/dashboard/runs?version=${run.workflowVersionId}&v=${run.workflow.version ?? ''}`)} title={t('Runs of this version')}>
                {run.workflow.version}
              </a>
            ) : (
              run.workflow.version
            )}
          </dd>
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
                  <span class="ap-step-time">
                    {step ? formatDuration(step.startedAt, step.finishedAt) : ''}
                    {step?.usage && Number(step.usage.cost) > 0 && <> · {formatCost(step.usage.cost)}</>}
                  </span>
                </div>
                {step?.usage && step.usage.calls > 0 && (
                  <p class="ap-meta">
                    {t('{calls} model calls, {tokens} tokens', { calls: step.usage.calls, tokens: new Intl.NumberFormat(lang).format(step.usage.promptTokens + step.usage.completionTokens) })}
                  </p>
                )}
                {step && step.attempt > 1 && <p class="ap-meta">{t('Attempt {n}', { n: step.attempt })}</p>}
                {step?.error && <p class="ap-step-error">{errorTextMessage(step.error.message ?? step.error.code ?? '', t)}</p>}
                {step &&
                  run.children
                    ?.filter((child) => child.parentStepId === step.id)
                    .map((child) => (
                      <p key={child.id} class="ap-meta">
                        <a href={l(`/dashboard/runs?id=${child.id}`)}>
                          {t('Open the run of {name} (version {version})', { name: child.workflow.name, version: child.workflow.version })}
                        </a>{' '}
                        <Status value={child.status} t={t} />
                      </p>
                    ))}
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
