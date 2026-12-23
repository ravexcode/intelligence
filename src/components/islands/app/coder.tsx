import { useEffect, useMemo, useState } from 'preact/hooks';
import type { LangProps } from '../../../i18n/app';
import {
  api,
  type BoardSummary,
  type CoderEvent,
  type CoderStatus,
  type CoderTask,
  type CoderTaskDetail,
  type CoderTaskStatus,
  type Repository,
} from '../../../lib/api';
import { splitGitDiff } from '../../../lib/diff';
import { openEventStream, type StreamStatus } from '../../../lib/stream';
import { DiffView } from './agent-lab';
import { BackLink, Empty, ErrorNote, Field, LoadState, PageHead, WithWorkspace, formatCost, formatDate, useAction, useLoad, type Ready } from './ui';

/**
 * Coder (C51-C54, backend/src/routes/coder.ts). Each turn runs in a fresh
 * sandbox (GitHub Codespaces) that is deleted at the end; the server copies
 * the code in and the changes out, then opens the pull request itself.
 * Corrections start a new turn on the same branch. Nothing is ever merged.
 */

export const CODER_STATUS: Record<CoderTaskStatus, string> = {
  QUEUED: 'Queued',
  RUNNING: 'Working',
  COMPLETED: 'Done',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
};

/** Activity lines; unknown types show their raw name. */
export const CODER_EVENT_TEXT: Record<string, string> = {
  'task.queued': 'Queued',
  'turn.started': 'Turn started',
  'source.downloaded': 'Code downloaded',
  'sandbox.created': 'Sandbox created',
  'sandbox.warning': 'Sandbox warning',
  'repository.detected': 'Project detected',
  'exec.started': 'Command started',
  'exec.finished': 'Command finished',
  'agent.finished': 'Agent finished',
  'tests.finished': 'Tests finished',
  'changes.collected': 'Changes collected',
  'sandbox.destroyed': 'Sandbox deleted',
  'github.written': 'Pull request updated',
  'github.skipped': 'No changes to push',
  'message.received': 'Correction received',
  'task.cancel_requested': 'Cancel requested',
  'task.cancelled': 'Cancelled',
  'task.completed': 'Turn completed',
  'task.failed': 'Turn failed',
};

export const isCoderActive = (status: CoderTaskStatus) => status === 'QUEUED' || status === 'RUNNING';

const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const num = (value: unknown): number | null => (typeof value === 'number' ? value : null);

function StatusPill({ t, status }: { t: Ready['i18n']['t']; status: CoderTaskStatus }) {
  const tone = status === 'COMPLETED' ? 'done' : status === 'FAILED' || status === 'CANCELLED' ? 'fail' : status === 'RUNNING' ? 'live' : 'wait';
  return <span class={`ap-status ${tone}`}>{t(CODER_STATUS[status])}</span>;
}

function SandboxNote({ i18n, status }: { i18n: Ready['i18n']; status: CoderStatus | undefined }) {
  const { t } = i18n;
  if (!status) return null;
  if (!status.configured) {
    return (
      <p class="ap-note" role="status">
        {t('The Coder sandbox isn’t set up on this server yet. An admin needs to configure GitHub Codespaces.')}
      </p>
    );
  }
  return status.networkIsolation === false ? (
    <p class="ap-hint">{t('Each turn runs in a new GitHub Codespace that is deleted when it ends. The sandbox can reach the internet; it never gets your repository credentials.')}</p>
  ) : null;
}

function NewTask({ i18n, workspace, status }: Ready & { status: CoderStatus | undefined }) {
  const { t, l } = i18n;
  const params = new URLSearchParams(window.location.search);
  const [boardId, setBoardId] = useState(params.get('board') ?? '');
  const [cardId, setCardId] = useState(params.get('card') ?? '');
  const options = useLoad(async () => {
    const [boards, repositories] = await Promise.all([
      api.boards(workspace.id).then(({ data }) => data, () => [] as BoardSummary[]),
      api.repositories(workspace.id).then(({ data }) => data, () => [] as Repository[]),
    ]);
    return { boards, repositories };
  }, [workspace.id]);
  const board = useLoad(() => (boardId ? api.board(boardId) : Promise.resolve(null)), [boardId]);
  const save = useAction(i18n);
  const disabled = save.busy || status?.configured === false;
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget as HTMLFormElement);
    const text = (key: string) => String(values.get(key) ?? '').trim();
    if (!cardId) return;
    void save.run(async () => {
      const task = await api.createCoderTask(workspace.id, {
        cardId,
        repositoryId: text('repository'),
        model: text('model'),
        ...(text('instructions') ? { instructions: text('instructions') } : {}),
      });
      window.location.assign(l(`/dashboard/coder?id=${task.id}`));
    });
  };
  const data = options.data;
  return (
    <form class="ap-form" onSubmit={submit}>
      <Field t={t} id="cd-board" label={t('Board')}>
        <select
          id="cd-board"
          class="select"
          required
          value={boardId}
          disabled={disabled}
          onChange={(event) => {
            setBoardId(event.currentTarget.value);
            setCardId('');
          }}
        >
          <option value="">{data ? t('Choose a board') : t('Loading…')}</option>
          {(data?.boards ?? []).map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </Field>
      <Field t={t} id="cd-card" label={t('Card')}>
        <select id="cd-card" class="select" required value={cardId} disabled={disabled || !board.data} onChange={(event) => setCardId(event.currentTarget.value)}>
          <option value="">{t('Choose a card')}</option>
          {(board.data?.cards ?? []).map((card) => (
            <option key={card.id} value={card.id}>
              {card.title}
            </option>
          ))}
        </select>
      </Field>
      <Field t={t} id="cd-repo" label={t('Repository')}>
        <select id="cd-repo" name="repository" class="select" required disabled={disabled}>
          {data?.repositories.length ? (
            data.repositories.map((repository) => (
              <option key={repository.id} value={repository.id}>
                {repository.fullName}
              </option>
            ))
          ) : (
            <option value="">{data ? t('No repositories. Connect GitHub first.') : t('Loading…')}</option>
          )}
        </select>
      </Field>
      <Field t={t} id="cd-model" label={t('Model')} hint={t('The model id your provider uses, for example anthropic/claude-sonnet-4-5.')}>
        <input id="cd-model" name="model" class="input" required maxLength={100} placeholder="openai/gpt-4o-mini" disabled={disabled} aria-describedby="cd-model-hint" />
      </Field>
      <div class="ap-wide">
        <Field t={t} id="cd-instructions" label={t('Instructions (optional)')}>
          <textarea id="cd-instructions" name="instructions" class="textarea" rows={4} maxLength={20000} disabled={disabled} />
        </Field>
      </div>
      {save.error && <ErrorNote i18n={i18n} error={save.error} />}
      <div class="ap-save ap-wide">
        <button class="btn btn-accent" disabled={disabled || !cardId}>
          {save.busy ? t('Starting…') : t('Start the Coder')}
        </button>
        <span class="ap-hint">{t('The Coder opens a pull request on a new intelligence/ branch. It never merges. It counts toward the budget.')}</span>
      </div>
    </form>
  );
}

function TaskList(ready: Ready) {
  const { i18n, workspace } = ready;
  const { t, l, lang } = i18n;
  const canEdit = workspace.role !== 'VIEWER';
  const status = useLoad(() => api.coderStatus(workspace.id), [workspace.id]);
  const state = useLoad(() => api.coderTasks(workspace.id).then(({ data }) => data), [workspace.id], 15_000);
  return (
    <>
      <PageHead title={t('Coder')} sub={t('Hand a card to the Coder: it changes the code in a disposable sandbox, runs the tests and opens a pull request.')} />
      <SandboxNote i18n={i18n} status={status.data} />
      <LoadState i18n={i18n} state={state}>
        {(tasks: CoderTask[]) =>
          tasks.length === 0 ? (
            <Empty title={t('No Coder tasks yet')}>
              <p>{canEdit ? t('Pick a card and a repository below.') : t('Editors start Coder tasks. Nothing to show yet.')}</p>
            </Empty>
          ) : (
            <ul class="erd-list">
              {tasks.map((task) => (
                <li key={task.id}>
                  <a class="ap-link" href={l(`/dashboard/coder?id=${task.id}`)}>
                    {task.prNumber ? t('PR #{number}', { number: task.prNumber }) : t('Task {id}', { id: task.id.slice(0, 8) })}
                  </a>
                  <span class="ap-hint">
                    <StatusPill t={t} status={task.status} /> {t('Turn {turn}', { turn: task.turn })} · {formatDate(task.createdAt, lang)}
                  </span>
                </li>
              ))}
            </ul>
          )
        }
      </LoadState>
      {canEdit && (
        <section class="ap-section" aria-labelledby="cd-new">
          <h2 id="cd-new">{t('New task')}</h2>
          <NewTask {...ready} status={status.data} />
        </section>
      )}
    </>
  );
}

/** One activity line, with the command output folded. */
function EventLine({ i18n, event }: { i18n: Ready['i18n']; event: CoderEvent }) {
  const { t } = i18n;
  const label = CODER_EVENT_TEXT[event.type] ? t(CODER_EVENT_TEXT[event.type]!) : event.type;
  const payload = event.payload ?? {};
  const command = str(payload.command);
  const exitCode = num(payload.exitCode);
  const detail =
    event.type === 'task.failed'
      ? str(payload.message)
      : event.type === 'sandbox.warning'
        ? str(payload.message)
        : event.type === 'agent.finished'
          ? str(payload.summary)
          : event.type === 'github.written'
            ? str(payload.prUrl)
            : '';
  return (
    <li>
      <strong>{label}</strong>
      {command && <code class="cd-command">{command}</code>}
      {exitCode !== null && <span class={`ap-pill ${exitCode === 0 ? '' : 'cd-fail'}`}>{t('exit {code}', { code: exitCode })}</span>}
      {detail && <span class="ap-hint"> {detail}</span>}
      {str(payload.output) && (
        <details>
          <summary>{t('Output')}</summary>
          <pre class="ap-output" tabIndex={0}>
            {str(payload.output)}
          </pre>
        </details>
      )}
    </li>
  );
}

function Activity({ i18n, task, onChange }: { i18n: Ready['i18n']; task: CoderTaskDetail; onChange: () => void }) {
  const { t } = i18n;
  const [events, setEvents] = useState<CoderEvent[]>([]);
  const [stream, setStream] = useState<StreamStatus>('stopped');
  const active = isCoderActive(task.status);
  const initial = useLoad(() => api.coderEvents(task.id).then(({ data }) => data), [task.id, task.turn]);
  useEffect(() => {
    if (initial.data) setEvents(initial.data);
  }, [initial.data]);
  const loaded = initial.data !== undefined;
  useEffect(() => {
    if (!loaded || !active) return;
    const close = openEventStream(api.coderStreamPath(task.id), {
      lastEventId: Math.max(0, ...(initial.data ?? []).map((event) => event.seq)),
      onEvent: (message) => {
        let payload: Record<string, unknown> = {};
        try {
          // The server sends { seq, type, payload }.
          const parsed = JSON.parse(message.data) as { payload?: unknown };
          if (parsed.payload && typeof parsed.payload === 'object') payload = parsed.payload as Record<string, unknown>;
        } catch {
          // keep empty
        }
        const seq = message.id ?? 0;
        setEvents((current) => (current.some((event) => event.seq === seq) ? current : [...current, { seq, type: message.event, payload }]));
        if (/^task\.(completed|failed|cancelled)$/.test(message.event) || message.event === 'github.written') onChange();
      },
      onStatus: setStream,
    });
    return close;
  }, [task.id, loaded, active]);
  return (
    <section class="ap-section" aria-labelledby="cd-activity">
      <h2 id="cd-activity">{t('Activity')}</h2>
      {active && <p class="ap-hint" role="status">{stream === 'live' ? t('Live') : t('Connecting…')}</p>}
      {events.length === 0 ? (
        <p class="ap-none">{t('No activity yet.')}</p>
      ) : (
        <ol class="ap-events cd-events" aria-live="polite">
          {events.map((event) => (
            <EventLine key={event.seq} i18n={i18n} event={event} />
          ))}
        </ol>
      )}
    </section>
  );
}

function Changes({ i18n, task }: { i18n: Ready['i18n']; task: CoderTaskDetail }) {
  const { t } = i18n;
  const diff = useLoad(() => api.coderDiff(task.id), [task.id, task.updatedAt]);
  const files = useMemo(() => splitGitDiff(diff.data?.diff ?? ''), [diff.data?.diff]);
  const download = useAction(i18n);
  return (
    <section class="ap-section" aria-labelledby="cd-diff">
      <h2 id="cd-diff">{t('Changes')}</h2>
      <LoadState i18n={i18n} state={diff}>
        {(data) =>
          files.length === 0 ? (
            <p class="ap-none">{t('No changes in the last turn.')}</p>
          ) : (
            <>
              {data.truncated && <p class="ap-hint">{t('The diff is long; this shows the first part.')}</p>}
              {files.map((file) => (
                <details key={file.path} class="erd-table" open={files.length <= 5}>
                  <summary>
                    <code>{file.path}</code> <span class="ap-pill">{file.status === 'added' ? t('Added') : file.status === 'deleted' ? t('Deleted') : t('Modified')}</span>
                  </summary>
                  <DiffView i18n={i18n} lines={file.lines} label={t('Changes to {file}', { file: file.path })} />
                </details>
              ))}
              {data.artifactId && (
                <button
                  type="button"
                  class="btn btn-ghost btn-sm"
                  disabled={download.busy}
                  onClick={() =>
                    void download.run(async () => {
                      const { url } = await api.artifactDownloadUrl(data.artifactId!);
                      if (/^https?:\/\//i.test(url)) window.open(url, '_blank', 'noopener');
                    })
                  }
                >
                  {t('Download full diff')}
                </button>
              )}
              {download.error && <ErrorNote i18n={i18n} error={download.error} />}
            </>
          )
        }
      </LoadState>
    </section>
  );
}

function Chat({ i18n, task, canEdit, onSent }: { i18n: Ready['i18n']; task: CoderTaskDetail; canEdit: boolean; onSent: () => void }) {
  const { t, lang } = i18n;
  const send = useAction(i18n);
  const busy = isCoderActive(task.status);
  return (
    <section class="ap-section" aria-labelledby="cd-chat">
      <h2 id="cd-chat">{t('Corrections')}</h2>
      {task.messages.length === 0 ? (
        <p class="ap-none">{t('No messages yet.')}</p>
      ) : (
        <ul class="ap-events cd-chat">
          {task.messages.map((message) => (
            <li key={message.id} class={message.role === 'AGENT' ? 'cd-agent' : 'cd-user'}>
              <strong>{message.role === 'AGENT' ? t('Coder') : t('You')}</strong>
              <span class="ap-hint"> {t('Turn {turn}', { turn: message.turn ?? 1 })} · {formatDate(message.createdAt, lang)}</span>
              <p class="ap-approval-message">{message.content}</p>
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <form
          class="ap-form single"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget as HTMLFormElement;
            const content = String(new FormData(form).get('content') ?? '').trim();
            if (!content) return;
            void send
              .run(async () => {
                await api.sendCoderMessage(task.id, content);
                onSent();
              })
              .then((ok) => ok && form.reset());
          }}
        >
          <Field t={t} id="cd-message" label={t('Ask for a change')} hint={busy ? t('Wait until the current turn ends.') : t('Starts a new turn in a new sandbox on the same branch and pushes a commit.')}>
            <textarea id="cd-message" name="content" class="textarea" rows={3} maxLength={10000} required disabled={busy || send.busy} aria-describedby="cd-message-hint" />
          </Field>
          {send.error && <ErrorNote i18n={i18n} error={send.error} />}
          <div class="ap-save">
            <button class="btn btn-accent" disabled={busy || send.busy}>
              {t('Send correction')}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function TaskDetail({ i18n, workspace, id }: Ready & { id: string }) {
  const { t, l, lang } = i18n;
  const canEdit = workspace.role !== 'VIEWER';
  const [live, setLive] = useState(true);
  const state = useLoad(() => api.coderTask(id), [id], live ? 10_000 : 0);
  const task = state.data;
  useEffect(() => setLive(task ? isCoderActive(task.status) : true), [task?.status]);
  const cancel = useAction(i18n);
  const [confirming, setConfirming] = useState(false);
  const reload = () => void state.reload();
  return (
    <>
      <BackLink href={l('/dashboard/coder')}>{t('All Coder tasks')}</BackLink>
      <LoadState i18n={i18n} state={state}>
        {() =>
          task && (
            <>
              <PageHead
                title={task.prNumber ? t('PR #{number}', { number: task.prNumber }) : t('Task {id}', { id: task.id.slice(0, 8) })}
                sub={t('Created {date} · {model} · {cost} · turn {turn}', { date: formatDate(task.createdAt, lang), model: task.model, cost: formatCost(task.cost), turn: task.turn })}
              >
                <StatusPill t={t} status={task.status} />
                {isCoderActive(task.status) && canEdit && (
                  confirming ? (
                    <>
                      <button
                        type="button"
                        class="btn btn-ghost btn-sm"
                        disabled={cancel.busy}
                        onClick={() =>
                          void cancel.run(async () => {
                            await api.cancelCoderTask(task.id);
                            setConfirming(false);
                            reload();
                          })
                        }
                      >
                        {t('Stop and delete the sandbox')}
                      </button>
                      <button type="button" class="btn btn-quiet btn-sm" onClick={() => setConfirming(false)}>
                        {t('Keep working')}
                      </button>
                    </>
                  ) : (
                    <button type="button" class="btn btn-ghost btn-sm" onClick={() => setConfirming(true)}>
                      {t('Cancel turn')}
                    </button>
                  )
                )}
              </PageHead>
              {cancel.error && <ErrorNote i18n={i18n} error={cancel.error} />}
              {isCoderActive(task.status) && (
                <p class="ap-note" role="status">
                  {t('The Coder is working in a sandbox. This page updates on its own.')}
                </p>
              )}
              {task.status === 'FAILED' && <ErrorNote i18n={i18n} error={t('The Coder couldn’t finish this turn.')} />}
              {task.status === 'FAILED' && task.error && <p class="ap-hint">{task.error}</p>}
              <dl class="pl-answers">
                <div>
                  <dt>{t('Pull request')}</dt>
                  <dd>
                    {task.prUrl && /^https:\/\//.test(task.prUrl) ? (
                      <a class="ap-link" href={task.prUrl} target="_blank" rel="noopener noreferrer">
                        {t('Open PR #{number} on GitHub', { number: task.prNumber ?? '' })}
                      </a>
                    ) : (
                      t('Not opened yet')
                    )}
                  </dd>
                </div>
                <div>
                  <dt>{t('Branch')}</dt>
                  <dd>{task.branch ? <code>{task.branch}</code> : t('Not created yet')}</dd>
                </div>
                <div>
                  <dt>{t('Tests')}</dt>
                  <dd>
                    {!task.testResult
                      ? t('Not run yet')
                      : task.testResult.command === null
                        ? t('No test command found')
                        : task.testResult.passed
                          ? t('{command} passed', { command: task.testResult.command })
                          : t('{command} failed (exit {code})', { command: task.testResult.command, code: task.testResult.exitCode ?? '' })}
                  </dd>
                </div>
              </dl>
              {task.testResult && task.testResult.passed === false && task.testResult.output && (
                <details>
                  <summary>{t('Test output')}</summary>
                  <pre class="ap-output" tabIndex={0}>
                    {task.testResult.output}
                  </pre>
                </details>
              )}
              {task.summary && (
                <section class="ap-section" aria-labelledby="cd-summary">
                  <h2 id="cd-summary">{t('Summary')}</h2>
                  <p class="ap-approval-message">{task.summary}</p>
                </section>
              )}
              <Activity i18n={i18n} task={task} onChange={reload} />
              {!isCoderActive(task.status) && <Changes i18n={i18n} task={task} />}
              <Chat i18n={i18n} task={task} canEdit={canEdit} onSent={reload} />
            </>
          )
        }
      </LoadState>
    </>
  );
}

export default function CoderView({ lang }: LangProps) {
  return (
    <WithWorkspace lang={lang}>
      {(ready) => {
        const id = new URLSearchParams(window.location.search).get('id');
        return id ? <TaskDetail {...ready} id={id} /> : <TaskList {...ready} />;
      }}
    </WithWorkspace>
  );
}
