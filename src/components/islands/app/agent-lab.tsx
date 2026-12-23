import { useEffect, useRef, useState } from 'preact/hooks';
import { Download, ExternalLink, GitPullRequest, RotateCcw } from 'lucide-preact';
import type { AppI18n } from '../../../i18n/app';
import {
  api,
  errorMessage,
  type AgentCompareResponse,
  type AgentEvaluation,
  type AgentsMdConflict,
  type AgentsMdPullRequest,
  type AgentTestCase,
  type AgentTestResponse,
  type AgentTestResult,
  type AgentVersion,
  type ApiError,
  type EvaluationInput,
  type RepositoryAgentsMd,
} from '../../../lib/api';
import { diffLines, hasChanges, parseUnifiedDiff, type DiffLine } from '../../../lib/diff';
import { EvaluationFailed, EvaluationTimeout, compareResult, isFinished, testResult, waitForEvaluation } from '../../../lib/evaluation';
import { Block, ErrorNote, Field, Status, formatCost, formatDate, useAction, useLoad } from './ui';

/** Agent phase 2: test cases, history, comparing and restoring versions, AGENTS.md. */

type Base = { i18n: AppI18n; agentId: string; versions: AgentVersion[] };

export const EVALUATION_STATUS: Record<AgentEvaluation['status'], string> = {
  QUEUED: 'Queued. It starts when a worker picks it up.',
  RUNNING: 'Running in the background. You can leave this page.',
  SUCCEEDED: 'Finished.',
  FAILED: 'The evaluation failed.',
};

/**
 * One background evaluation of a kind: starts it, follows it, and on load
 * picks up one that is still running, so a reload does not lose it.
 */
function useEvaluation(i18n: AppI18n, agentId: string, kind: AgentEvaluation['kind'], onDone: () => void) {
  const { t } = i18n;
  const [current, setCurrent] = useState<AgentEvaluation>();
  const [error, setError] = useState('');
  const controller = useRef<AbortController>(undefined);

  const follow = async (evaluation: AgentEvaluation) => {
    controller.current?.abort();
    const own = new AbortController();
    controller.current = own;
    setError('');
    try {
      setCurrent(await waitForEvaluation(agentId, evaluation, { signal: own.signal, onUpdate: (next) => !own.signal.aborted && setCurrent(next) }));
      onDone();
    } catch (cause) {
      if (own.signal.aborted) return;
      if (cause instanceof EvaluationFailed) setError(t('The evaluation failed: {reason}', { reason: cause.evaluation.error ?? '–' }));
      else if (cause instanceof EvaluationTimeout) setError(t('It’s taking longer than expected. The result will appear in the test history.'));
      else setError(errorMessage(cause, t));
    }
  };

  useEffect(() => {
    let alive = true;
    api.evaluations(agentId).then(
      ({ data }) => {
        const pending = data.find((item) => item.kind === kind && !isFinished(item));
        if (alive && pending) void follow(pending);
      },
      () => {
        /* Resuming is a convenience; the history still shows finished results. */
      },
    );
    return () => {
      alive = false;
      controller.current?.abort();
    };
  }, [agentId, kind]);

  const start = async (input: EvaluationInput) => {
    setError('');
    setCurrent(undefined);
    try {
      await follow(await api.startEvaluation(agentId, input));
    } catch (cause) {
      setError(errorMessage(cause, t));
    }
  };

  const busy = current !== undefined && !isFinished(current) && error === '';
  return { current, error, busy, start, status: current && busy ? t(EVALUATION_STATUS[current.status]) : '' };
}

export function DiffView({ i18n, lines, label }: { i18n: AppI18n; lines: DiffLine[]; label: string }) {
  const { t } = i18n;
  if (!hasChanges(lines)) return <p class="ap-none">{t('No differences.')}</p>;
  const added = lines.filter((line) => line.kind === 'added').length;
  const removed = lines.filter((line) => line.kind === 'removed').length;
  return (
    <>
      <p class="ap-hint">{t('{added} lines added, {removed} removed', { added, removed })}</p>
      <pre class="ap-output ag-diff" tabIndex={0} aria-label={label}>
        {lines.map((line, index) => (
          <span key={index} class={`ag-diff-${line.kind}`}>
            {line.kind === 'added' ? '+ ' : line.kind === 'removed' ? '- ' : '  '}
            {line.text}
            {'\n'}
          </span>
        ))}
      </pre>
    </>
  );
}

/** "Passed", "Failed" or nothing when the case has no expected text. */
function Verdict({ i18n, result }: { i18n: AppI18n; result: Pick<AgentTestResult, 'status' | 'passed'> }) {
  const { t } = i18n;
  if (result.status === 'FAILED') return <Status t={t} value="FAILED" />;
  if (result.passed === true) return <span class="ap-status done">{t('Passed')}</span>;
  if (result.passed === false) return <span class="ap-status fail">{t('Didn’t pass')}</span>;
  return <Status t={t} value="SUCCEEDED" />;
}

function VersionSelect({ i18n, id, label, versions, value, onChange, disabled }: { i18n: AppI18n; id: string; label: string; versions: AgentVersion[]; value: number; onChange: (version: number) => void; disabled?: boolean }) {
  const { t } = i18n;
  return (
    <Field t={t} id={id} label={label}>
      <select id={id} class="select" value={value} disabled={disabled} onChange={(event) => onChange(Number(event.currentTarget.value))}>
        {versions.map((item) => (
          <option key={item.id} value={item.version}>
            {t('Version {version}', { version: item.version })}
          </option>
        ))}
      </select>
    </Field>
  );
}

function Summary({ i18n, response }: { i18n: AppI18n; response: Required<AgentTestResponse> }) {
  const { t } = i18n;
  const { summary } = response;
  return (
    <dl class="ap-facts">
      <div>
        <dt>{t('Cases')}</dt>
        <dd>{summary.total}</dd>
      </div>
      <div>
        <dt>{t('Passed')}</dt>
        <dd>{summary.passed}</dd>
      </div>
      <div>
        <dt>{t('Didn’t pass')}</dt>
        <dd>{summary.failed}</dd>
      </div>
      <div>
        <dt>{t('Cost')}</dt>
        <dd>{formatCost(summary.cost)}</dd>
      </div>
      <div>
        <dt>{t('Duration')}</dt>
        <dd>{(summary.durationMs / 1000).toFixed(1)} s</dd>
      </div>
    </dl>
  );
}

function CaseForm({ i18n, initial, busy, onSubmit, onCancel }: { i18n: AppI18n; initial?: AgentTestCase; busy: boolean; onSubmit: (body: { name: string; input: string; expected: string | null }) => void; onCancel?: () => void }) {
  const { t } = i18n;
  const prefix = initial ? `case-${initial.id}` : 'case-new';
  return (
    <form
      class="ap-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (busy) return;
        const values = new FormData(event.currentTarget as HTMLFormElement);
        const text = (name: string) => String(values.get(name) ?? '');
        if (!text('name').trim() || !text('input').trim()) return;
        onSubmit({ name: text('name').trim(), input: text('input'), expected: text('expected').trim() || null });
        if (!initial) (event.currentTarget as HTMLFormElement).reset();
      }}
    >
      <Field t={t} id={`${prefix}-name`} label={t('Case name')}>
        <input id={`${prefix}-name`} name="name" class="input" required maxLength={100} defaultValue={initial?.name ?? ''} disabled={busy} />
      </Field>
      <Field t={t} id={`${prefix}-expected`} label={t('Expected text (optional)')} hint={t('The case passes when the output contains this text. Capitals don’t matter.')}>
        <input id={`${prefix}-expected`} name="expected" class="input" maxLength={5000} defaultValue={initial?.expected ?? ''} disabled={busy} aria-describedby={`${prefix}-expected-hint`} />
      </Field>
      <div class="ap-wide">
        <Field t={t} id={`${prefix}-input`} label={t('Case input')}>
          <textarea id={`${prefix}-input`} name="input" class="textarea" rows={3} required maxLength={20_000} defaultValue={initial?.input ?? ''} disabled={busy} />
        </Field>
      </div>
      <div class="ap-actions ap-wide">
        <button class="btn btn-accent btn-sm" disabled={busy}>
          {initial ? t('Save case') : t('Add case')}
        </button>
        {onCancel && (
          <button type="button" class="btn btn-quiet btn-sm" disabled={busy} onClick={onCancel}>
            {t('Cancel')}
          </button>
        )}
      </div>
    </form>
  );
}

export function TestCases({ i18n, agentId, versions, canEdit, onRan }: Base & { canEdit: boolean; onRan: () => void }) {
  const { t } = i18n;
  const state = useLoad(() => api.testCases(agentId).then(({ data }) => data), [agentId]);
  const save = useAction(i18n);
  const evaluation = useEvaluation(i18n, agentId, 'TEST_CASES', onRan);
  const [editing, setEditing] = useState('');
  const [deleting, setDeleting] = useState('');
  const [version, setVersion] = useState(versions[0]?.version ?? 1);
  const [status, setStatus] = useState('');
  const result = evaluation.current ? testResult(evaluation.current) : null;

  const change = (task: () => Promise<unknown>, done: string) =>
    void save.run(async () => {
      setStatus('');
      await task();
      await state.reload();
      setEditing('');
      setDeleting('');
      setStatus(done);
    });

  return (
    <Block i18n={i18n} state={state} id="agent-cases" title={t('Test cases')}>
      {(cases) => (
        <>
          <p class="ap-hint">{t('Saved inputs you run against any version, to see if a change made the agent better or worse.')}</p>
          {cases.length === 0 && <p class="ap-none">{t('No test cases yet.')}</p>}
          {cases.length > 0 && (
            <ul class="ag-cases">
              {cases.map((item) =>
                editing === item.id ? (
                  <li key={item.id}>
                    <CaseForm
                      i18n={i18n}
                      initial={item}
                      busy={save.busy}
                      onCancel={() => setEditing('')}
                      onSubmit={(body) => change(() => api.updateTestCase(agentId, item.id, body), t('Case saved.'))}
                    />
                  </li>
                ) : (
                  <li key={item.id}>
                    <div class="ag-case-head">
                      <strong>{item.name}</strong>
                      {canEdit && (
                        <span class="ap-actions">
                          {deleting === item.id ? (
                            <>
                              <span>{t('Delete this case?')}</span>
                              <button type="button" class="btn btn-accent btn-sm" disabled={save.busy} onClick={() => change(() => api.deleteTestCase(agentId, item.id), t('Case deleted.'))}>
                                {t('Delete')}
                              </button>
                              <button type="button" class="btn btn-quiet btn-sm" onClick={() => setDeleting('')}>
                                {t('Cancel')}
                              </button>
                            </>
                          ) : (
                            <>
                              <button type="button" class="btn btn-ghost btn-sm" aria-label={t('Edit {name}', { name: item.name })} onClick={() => setEditing(item.id)}>
                                {t('Edit')}
                              </button>
                              <button type="button" class="btn btn-quiet btn-sm" aria-label={t('Delete {name}', { name: item.name })} onClick={() => setDeleting(item.id)}>
                                {t('Delete')}
                              </button>
                            </>
                          )}
                        </span>
                      )}
                    </div>
                    <p class="ag-case-input">{item.input}</p>
                    {item.expected && <p class="ap-hint">{t('Expects: {text}', { text: item.expected })}</p>}
                  </li>
                ),
              )}
            </ul>
          )}
          <p class="ap-hint" role="status">
            {status}
          </p>
          {save.error && <ErrorNote i18n={i18n} error={save.error} />}
          {canEdit && (
            <details class="ag-add" open={cases.length === 0}>
              <summary>{t('Add a test case')}</summary>
              <CaseForm i18n={i18n} busy={save.busy} onSubmit={(body) => change(() => api.addTestCase(agentId, body), t('Case added.'))} />
            </details>
          )}
          {canEdit && cases.length > 0 && (
            <form
              class="ap-inline-form ag-run"
              onSubmit={(event) => {
                event.preventDefault();
                if (evaluation.busy) return;
                void evaluation.start({ kind: 'test_cases', version });
              }}
            >
              <VersionSelect i18n={i18n} id="cases-version" label={t('Version to run')} versions={versions} value={version} onChange={setVersion} disabled={evaluation.busy} />
              <button class="btn btn-accent" disabled={evaluation.busy}>
                {evaluation.busy ? t('Running {count} cases…', { count: cases.length }) : t('Run all cases')}
              </button>
              {evaluation.error && <ErrorNote i18n={i18n} error={evaluation.error} />}
            </form>
          )}
          <div aria-live="polite">
            {evaluation.status && <p class="ap-hint">{evaluation.status}</p>}
            {result && (
              <div class="ap-test-result">
                <Summary i18n={i18n} response={result} />
                <ResultList i18n={i18n} results={result.data} />
              </div>
            )}
          </div>
        </>
      )}
    </Block>
  );
}

function ResultList({ i18n, results }: { i18n: AppI18n; results: AgentTestResult[] }) {
  const { t } = i18n;
  return (
    <ul class="ag-results">
      {results.map((item) => (
        <li key={item.id}>
          <details>
            <summary>
              <span>{item.name ?? t('Free input')}</span>
              <Verdict i18n={i18n} result={item} />
              <span class="ap-hint">{formatCost(item.cost)}</span>
            </summary>
            {item.error && <ErrorNote i18n={i18n} error={item.error} />}
            {item.output !== null && (
              <pre class="ap-output" tabIndex={0}>
                {item.output}
              </pre>
            )}
          </details>
        </li>
      ))}
    </ul>
  );
}

export function TestHistory({ i18n, agentId, versions, refresh }: Base & { refresh: number }) {
  const { t, lang } = i18n;
  const [version, setVersion] = useState(0);
  const state = useLoad(() => api.testRuns(agentId, version || undefined).then(({ data }) => data), [agentId, version, refresh]);
  return (
    <Block
      i18n={i18n}
      state={state}
      id="agent-history"
      title={t('Test history')}
      actions={
        <label class="ag-filter">
          <span class="sr-only">{t('Filter by version')}</span>
          <select class="select" value={version} onChange={(event) => setVersion(Number(event.currentTarget.value))}>
            <option value={0}>{t('All versions')}</option>
            {versions.map((item) => (
              <option key={item.id} value={item.version}>
                {t('Version {version}', { version: item.version })}
              </option>
            ))}
          </select>
        </label>
      }
    >
      {(runs) =>
        runs.length === 0 ? (
          <p class="ap-none">{version ? t('No tests for this version yet.') : t('No tests yet. Results of every test appear here.')}</p>
        ) : (
          <div class="ap-table-wrap">
            <table class="ap-table">
              <thead>
                <tr>
                  <th scope="col">{t('Case')}</th>
                  <th scope="col">{t('Version')}</th>
                  <th scope="col">{t('Result')}</th>
                  <th scope="col" class="num">{t('Cost')}</th>
                  <th scope="col">{t('When')}</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((item) => (
                  <tr key={item.id}>
                    <th scope="row">
                      <details class="ag-history-item">
                        <summary>{item.testCaseName ?? t('Free input')}</summary>
                        {item.error && <ErrorNote i18n={i18n} error={item.error} />}
                        {item.output !== null && (
                          <pre class="ap-output" tabIndex={0}>
                            {item.output}
                          </pre>
                        )}
                      </details>
                    </th>
                    <td data-label={t('Version')}>{item.version}</td>
                    <td data-label={t('Result')}>
                      <Verdict i18n={i18n} result={item} />
                    </td>
                    <td data-label={t('Cost')} class="num">
                      {formatCost(item.cost)}
                    </td>
                    <td data-label={t('When')}>{formatDate(item.createdAt, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      }
    </Block>
  );
}

/** Fields of two versions that differ, as [label, before, after]. */
export function configChanges(t: AppI18n['t'], a: AgentVersion, b: AgentVersion): [string, string, string][] {
  const none = t('None');
  // Older versions have no list: they allow every tool the workspace allows.
  const mcpText = (version: AgentVersion) =>
    version.mcpTools?.length ? [...version.mcpTools].map((ref) => ref.slice(ref.indexOf(':') + 1)).sort().join(', ') : t('Every allowed tool');
  const rows: [string, string, string][] = [
    [t('Model'), a.model, b.model],
    [t('Fallback model'), a.fallbackModel ?? none, b.fallbackModel ?? none],
    [t('Allowed tools'), [...a.tools].sort().join(', ') || none, [...b.tools].sort().join(', ') || none],
    [t('MCP tools'), mcpText(a), mcpText(b)],
    [t('Max steps'), String(a.maxSteps), String(b.maxSteps)],
    [t('Timeout'), `${a.timeoutMs / 1000} s`, `${b.timeoutMs / 1000} s`],
    [t('Cost limit'), a.maxCost === null ? t('No limit') : formatCost(a.maxCost), b.maxCost === null ? t('No limit') : formatCost(b.maxCost)],
    [t('Temperature'), a.temperature === null ? none : String(a.temperature), b.temperature === null ? none : String(b.temperature)],
  ];
  return rows.filter(([, before, after]) => before !== after);
}

export function CompareVersions({ i18n, agentId, versions, canEdit, onRan }: Base & { canEdit: boolean; onRan: () => void }) {
  const { t } = i18n;
  const [a, setA] = useState(versions[1]?.version ?? versions[0]?.version ?? 1);
  const [b, setB] = useState(versions[0]?.version ?? 1);
  const evaluation = useEvaluation(i18n, agentId, 'COMPARE', onRan);
  const finished = evaluation.current ? compareResult(evaluation.current) : null;
  // A comparison of other versions (picked up after a reload) is not shown under this pair.
  const result: AgentCompareResponse | null = finished && finished.a.version === a && finished.b.version === b ? finished : null;
  const run = { busy: evaluation.busy };
  const va = versions.find((item) => item.version === a);
  const vb = versions.find((item) => item.version === b);
  if (versions.length < 2) return <p class="ap-none">{t('Save a second version to compare.')}</p>;
  const changes = va && vb ? configChanges(t, va, vb) : [];
  const byCase = (list: AgentTestResult[]) => new Map(list.map((item) => [item.testCaseId ?? item.id, item]));

  return (
    <>
      <div class="ap-inline-form ag-compare-pick">
        <VersionSelect i18n={i18n} id="compare-a" label={t('From')} versions={versions} value={a} onChange={setA} disabled={run.busy} />
        <VersionSelect i18n={i18n} id="compare-b" label={t('To')} versions={versions} value={b} onChange={setB} disabled={run.busy} />
      </div>
      {a === b ? (
        <p class="ap-none">{t('Choose two different versions.')}</p>
      ) : (
        va &&
        vb && (
          <>
            <h3 class="ap-kicker">{t('Configuration')}</h3>
            {changes.length === 0 ? (
              <p class="ap-none">{t('Same model, tools and limits.')}</p>
            ) : (
              <div class="ap-table-wrap">
                <table class="ap-table">
                  <thead>
                    <tr>
                      <th scope="col">{t('Setting')}</th>
                      <th scope="col">{t('Version {version}', { version: a })}</th>
                      <th scope="col">{t('Version {version}', { version: b })}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {changes.map(([label, before, after]) => (
                      <tr key={label}>
                        <th scope="row">{label}</th>
                        <td data-label={t('Version {version}', { version: a })}>{before}</td>
                        <td data-label={t('Version {version}', { version: b })}>{after}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <h3 class="ap-kicker">{t('Instructions')}</h3>
            <DiffView i18n={i18n} lines={diffLines(va.instructions, vb.instructions)} label={t('Instruction changes')} />
            {canEdit && (
              <div class="ap-actions ag-run">
                <button type="button" class="btn btn-accent" disabled={run.busy} onClick={() => void evaluation.start({ kind: 'compare', versionA: a, versionB: b })}>
                  {run.busy ? t('Running test cases on both…') : t('Run test cases on both')}
                </button>
              </div>
            )}
            {evaluation.error && <ErrorNote i18n={i18n} error={evaluation.error} />}
            <div aria-live="polite">
              {evaluation.status && <p class="ap-hint">{evaluation.status}</p>}
              {result && (
                <div class="ap-test-result">
                  <div class="ag-compare">
                    <div>
                      <h3 class="ap-kicker">{t('Version {version}', { version: result.a.version })}</h3>
                      <Summary i18n={i18n} response={result.a} />
                    </div>
                    <div>
                      <h3 class="ap-kicker">{t('Version {version}', { version: result.b.version })}</h3>
                      <Summary i18n={i18n} response={result.b} />
                    </div>
                  </div>
                  <div class="ap-table-wrap">
                    <table class="ap-table">
                      <thead>
                        <tr>
                          <th scope="col">{t('Case')}</th>
                          <th scope="col">{t('Version {version}', { version: result.a.version })}</th>
                          <th scope="col">{t('Version {version}', { version: result.b.version })}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...byCase(result.a.data)].map(([key, left]) => {
                          const right = byCase(result.b.data).get(key);
                          return (
                            <tr key={key}>
                              <th scope="row">{left.name ?? t('Free input')}</th>
                              <td data-label={t('Version {version}', { version: result.a.version })}>
                                <Verdict i18n={i18n} result={left} />
                              </td>
                              <td data-label={t('Version {version}', { version: result.b.version })}>{right ? <Verdict i18n={i18n} result={right} /> : '–'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </>
        )
      )}
    </>
  );
}

export function VersionList({ i18n, agentId, versions, canEdit, onRestored }: Base & { canEdit: boolean; onRestored: () => Promise<void> }) {
  const { t, lang } = i18n;
  const restore = useAction(i18n);
  const [busy, setBusy] = useState(0);
  const [status, setStatus] = useState('');
  const latest = versions[0]?.version;
  /**
   * `restoredFrom` comes from the server. Older versions only have the
   * Spanish note the server used to write, so that one is still recognised.
   */
  const note = (item: AgentVersion) => {
    const legacy = item.note ? /^Restaurada desde la versión (\d+)$/.exec(item.note) : null;
    const from = item.restoredFrom ?? (legacy ? Number(legacy[1]) : null);
    if (from) return t('Restored from version {version}', { version: from });
    return item.note;
  };
  return (
    <>
      <ol class="ap-versions">
        {versions.map((item) => (
          <li key={item.id}>
            <strong>{t('Version {version}', { version: item.version })}</strong>
            {item.version === latest && <span class="ap-pill accent">{t('Latest')}</span>}
            <span>{item.model}</span>
            <span class="ap-hint">{formatDate(item.createdAt, lang)}</span>
            {note(item) && <span class="ap-hint">{note(item)}</span>}
            {canEdit && item.version !== latest && (
              <button
                type="button"
                class="btn btn-ghost btn-sm ag-restore"
                disabled={restore.busy}
                aria-label={t('Restore version {version}', { version: item.version })}
                onClick={() => {
                  setBusy(item.version);
                  setStatus('');
                  void restore.run(async () => {
                    const created = await api.restoreAgentVersion(agentId, item.version);
                    await onRestored();
                    setStatus(t('Version {from} restored as version {to}.', { from: item.version, to: created.version }));
                  });
                }}
              >
                <RotateCcw size={14} /> {restore.busy && busy === item.version ? t('Restoring…') : t('Restore')}
              </button>
            )}
          </li>
        ))}
      </ol>
      <p class="ap-hint" role="status">
        {status}
      </p>
      {restore.error && <ErrorNote i18n={i18n} error={restore.error} />}
    </>
  );
}

function download(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AgentsMdPanel({ i18n, agentId, versions }: Base) {
  const { t } = i18n;
  const [version, setVersion] = useState(versions[0]?.version ?? 1);
  const state = useLoad(() => api.agentsMd(agentId, version), [agentId, version]);
  const [content, setContent] = useState<string>();
  const [current, setCurrent] = useState<{ name: string; text: string }>();
  const [fileError, setFileError] = useState('');
  useEffect(() => setContent(state.data?.content), [state.data]);
  const text = content ?? state.data?.content ?? '';
  const edited = state.data !== undefined && text !== state.data.content;

  return (
    <Block
      i18n={i18n}
      state={state}
      id="agent-md"
      title="AGENTS.md"
      actions={
        <label class="ag-filter">
          <span class="sr-only">{t('Version for AGENTS.md')}</span>
          <select class="select" value={version} onChange={(event) => setVersion(Number(event.currentTarget.value))}>
            {versions.map((item) => (
              <option key={item.id} value={item.version}>
                {t('Version {version}', { version: item.version })}
              </option>
            ))}
          </select>
        </label>
      }
    >
      {(md) => (
        <>
          <p class="ap-hint">{t('Generated from this version. Edit it here before downloading; secrets are removed by the server.')}</p>
          <Field t={t} id="agents-md" label={t('Content')}>
            <textarea id="agents-md" class="textarea ag-md" rows={14} spellcheck={false} value={text} onInput={(event) => setContent(event.currentTarget.value)} />
          </Field>
          <div class="ap-actions ag-md-actions">
            <button type="button" class="btn btn-accent" onClick={() => download(md.filename, text)}>
              <Download size={15} /> {t('Download {file}', { file: md.filename })}
            </button>
            {edited && (
              <button type="button" class="btn btn-quiet" onClick={() => setContent(md.content)}>
                {t('Undo my edits')}
              </button>
            )}
          </div>
          <h3 class="ap-kicker ag-md-compare">{t('Compare with the AGENTS.md you have')}</h3>
          <p class="ap-hint">{t('Pick the file from your repository. It stays in this browser.')}</p>
          <input
            type="file"
            class="input ag-file"
            accept=".md,text/markdown,text/plain"
            aria-label={t('Your current AGENTS.md')}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              setFileError('');
              if (!file) return setCurrent(undefined);
              if (file.size > 512 * 1024) return setFileError(t('That file is too large. AGENTS.md files are usually a few KB.'));
              void file.text().then((value) => setCurrent({ name: file.name, text: value }));
            }}
          />
          {fileError && <ErrorNote i18n={i18n} error={fileError} />}
          {current && <DiffView i18n={i18n} lines={diffLines(current.text, text)} label={t('Changes from {file}', { file: current.name })} />}
        </>
      )}
    </Block>
  );
}

/** 409 from the pull request endpoint: the repository has (or changed) its AGENTS.md. */
export function agentsMdConflict(error: unknown): AgentsMdConflict | null {
  const { status, code, details } = (error ?? {}) as ApiError;
  if (status !== 409 || (code !== 'AGENTS_MD_CONFIRMATION_REQUIRED' && code !== 'AGENTS_MD_CHANGED')) return null;
  const value = details as Partial<AgentsMdConflict> | undefined;
  return value && typeof value.existingSha === 'string' && typeof value.diff === 'string' ? (value as AgentsMdConflict) : null;
}

/**
 * AGENTS.md for one connected repository (C32): the server reads its stack
 * and commands, diffs against the file it already has and opens a pull request
 * on an `intelligence/agents-md-*` branch. Replacing a file needs the person to
 * confirm the diff they saw (`expectedSha`).
 */
export function RepositoryAgentsMdPanel({ i18n, agentId, versions, workspaceId, canEdit }: Base & { workspaceId: string; canEdit: boolean }) {
  const { t, l } = i18n;
  const repos = useLoad(() => api.repositories(workspaceId).then(({ data }) => data), [workspaceId]);
  const [repositoryId, setRepositoryId] = useState('');
  const [version, setVersion] = useState(versions[0]?.version ?? 1);
  const [preview, setPreview] = useState<RepositoryAgentsMd>();
  const [content, setContent] = useState('');
  /** Sha and diff the person confirmed; set from the preview or from a 409. */
  const [confirm, setConfirm] = useState<AgentsMdConflict | null>(null);
  const [opened, setOpened] = useState<AgentsMdPullRequest>();
  const check = useAction(i18n);
  const open = useAction(i18n);

  const repoId = repositoryId || repos.data?.[0]?.id || '';
  useEffect(() => {
    setPreview(undefined);
    setOpened(undefined);
    setConfirm(null);
  }, [repoId, version]);

  if (repos.error) return <ErrorNote i18n={i18n} error={repos.error} retry={repos.reload} />;
  if (!repos.data) return null;
  if (repos.data.length === 0) {
    return (
      <p class="ap-none">
        {t('Connect a GitHub repository to build an AGENTS.md for it.')} <a href={l('/dashboard/repositories')}>{t('Repositories')}</a>
      </p>
    );
  }

  const inspect = () =>
    void check.run(async () => {
      const result = await api.agentsMdForRepository(agentId, repoId, version);
      setPreview(result);
      setContent(result.content);
      setOpened(undefined);
      setConfirm(result.existing && result.diff !== null ? { existingSha: result.existing.sha, diff: result.diff } : null);
    });

  const submit = () =>
    void open.run(async () => {
      if (!preview) return;
      try {
        setOpened(
          await api.agentsMdPullRequest(agentId, {
            repositoryId: repoId,
            version,
            ...(content !== preview.content ? { content } : {}),
            ...(confirm ? { expectedSha: confirm.existingSha } : {}),
          }),
        );
      } catch (cause) {
        const conflict = agentsMdConflict(cause);
        // Show the new diff; the next click confirms this one.
        if (conflict) setConfirm(conflict);
        throw cause;
      }
    });

  const replaces = preview?.existing !== null && preview !== undefined;
  return (
    <>
      <div class="ap-inline-form">
        <Field t={t} id="md-repo" label={t('Repository')}>
          <select id="md-repo" class="select" value={repoId} disabled={check.busy || open.busy} onChange={(event) => setRepositoryId(event.currentTarget.value)}>
            {repos.data.map((repo) => (
              <option key={repo.id} value={repo.id}>
                {repo.fullName}
              </option>
            ))}
          </select>
        </Field>
        <VersionSelect i18n={i18n} id="md-repo-version" label={t('Version')} versions={versions} value={version} onChange={setVersion} disabled={check.busy || open.busy} />
        <button type="button" class="btn btn-ghost" disabled={check.busy || !repoId} onClick={inspect}>
          {check.busy ? t('Reading the repository…') : t('Read repository')}
        </button>
      </div>
      {check.error && <ErrorNote i18n={i18n} error={check.error} />}
      {preview && (
        <div aria-live="polite">
          <dl class="ap-facts">
            <div>
              <dt>{t('Stack')}</dt>
              <dd>{preview.detected.stack.join(', ') || t('Not detected')}</dd>
            </div>
            <div>
              <dt>{t('Read from')}</dt>
              <dd>{preview.detected.sources.join(', ') || '–'}</dd>
            </div>
            <div>
              <dt>AGENTS.md</dt>
              <dd>{replaces ? t('Already in the repository') : t('Not in the repository yet')}</dd>
            </div>
          </dl>
          {Object.keys(preview.detected.commands).length > 0 && (
            <>
              <h3 class="ap-kicker">{t('Commands')}</h3>
              <ul class="ap-pills">
                {Object.entries(preview.detected.commands).map(([name, command]) => (
                  <li key={name} class="ap-pill">
                    {name}: <code>{command}</code>
                  </li>
                ))}
              </ul>
            </>
          )}
          <Field t={t} id="agents-md-repo" label={t('Content for {repo}', { repo: preview.repository.fullName })}>
            <textarea id="agents-md-repo" class="textarea ag-md" rows={12} spellcheck={false} value={content} disabled={open.busy} onInput={(event) => setContent(event.currentTarget.value)} />
          </Field>
          {confirm && (
            <>
              <h3 class="ap-kicker">{t('Changes to the AGENTS.md in the repository')}</h3>
              {content !== preview.content && <p class="ap-hint">{t('This diff is the generated file. Your edits are sent as they are.')}</p>}
              <DiffView i18n={i18n} lines={parseUnifiedDiff(confirm.diff)} label={t('Changes to the AGENTS.md in the repository')} />
            </>
          )}
          {!preview.changed && content === preview.content ? (
            <p class="ap-none">{t('The repository already has this AGENTS.md.')}</p>
          ) : canEdit ? (
            <div class="ap-actions ag-md-actions">
              <button type="button" class="btn btn-accent" disabled={open.busy || !content.trim()} onClick={submit}>
                <GitPullRequest size={15} />{' '}
                {open.busy ? t('Opening pull request…') : confirm ? t('Confirm and open pull request') : t('Open pull request')}
              </button>
              <span class="ap-hint">{t('A person reviews and merges it. Intelligence never writes to the default branch.')}</span>
            </div>
          ) : (
            <p class="ap-hint">{t('Editors open pull requests. You can read the preview.')}</p>
          )}
          {open.error && <ErrorNote i18n={i18n} error={open.error} />}
          {opened && (
            <p class="ap-hint" role="status">
              {opened.status === 'opened' ? (
                <>
                  {t('Pull request #{number} opened on {branch}.', { number: opened.pullRequest.number, branch: opened.branch })}{' '}
                  <a href={opened.pullRequest.url} target="_blank" rel="noopener noreferrer">
                    {t('Open on GitHub')} <ExternalLink size={13} />
                  </a>
                </>
              ) : (
                t('Nothing to change: the repository already has this AGENTS.md.')
              )}
              {opened.redacted && <> {t('Secrets were removed from the file before sending it.')}</>}
            </p>
          )}
        </div>
      )}
    </>
  );
}
