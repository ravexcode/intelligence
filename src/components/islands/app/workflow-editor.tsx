import { useEffect, useRef, useState } from 'preact/hooks';
import { ArrowLeft, Play, Plus, Trash2 } from 'lucide-preact';
import { api, type ApiError, type CompileProblem, type NodeType, type Scene, type WorkflowDetail } from '../../../lib/api';
import { buildScene, newId, parseScene, starterSteps, type Step } from '../../../lib/scene';
import { NODE_LABELS } from './node-types';
import { StepConnections, StepFields } from './step-fields';
import { ErrorNote, Loading, PageHead, useAction, useLoad, type Ready } from './ui';
import { WorkflowPreview } from './workflow-preview';

const PROBLEMS: Record<string, string> = {
  MISSING_TRIGGER: 'Add a Start step.',
  MULTIPLE_TRIGGERS: 'Keep only one Start step.',
  MISSING_OUTPUT: 'Add an Output step.',
  INVALID_EDGE: 'Check where this step goes next.',
  UNREACHABLE_NODE: 'No other step leads here.',
  CYCLE: 'The steps form a loop. A workflow must move forward.',
  INVALID_CONFIG: 'Complete the fields of this step.',
  UNKNOWN_NODE_TYPE: 'This step type isn’t supported.',
};

const NEW_CONFIG: Record<NodeType, Record<string, unknown>> = {
  trigger: { event: 'manual' },
  agent: { prompt: '', model: '' },
  condition: { expression: '' },
  http: { method: 'GET', url: '' },
  human_approval: { message: '' },
  output: { name: 'result' },
};

function RunDialog({ i18n, workflow, onClose }: Pick<Ready, 'i18n'> & { workflow: WorkflowDetail; onClose: () => void }) {
  const { t, l } = i18n;
  const dialog = useRef<HTMLDialogElement>(null);
  const { busy, error, run } = useAction(i18n);
  const [inputError, setInputError] = useState('');
  useEffect(() => dialog.current?.showModal(), []);

  const start = (event: SubmitEvent) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget as HTMLFormElement);
    const raw = String(values.get('input')).trim();
    const budget = String(values.get('budget')).trim();
    let input: unknown = {};
    try {
      if (raw) input = JSON.parse(raw);
      if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new Error();
    } catch {
      setInputError(t('Write a JSON object, for example {example}.', { example: '{"name": "Ana"}' }));
      return;
    }
    setInputError('');
    void run(async () => {
      const { runId } = await api.startRun(workflow.id, {
        input: input as Record<string, unknown>,
        ...(budget ? { budget: Number(budget) } : {}),
      });
      window.location.assign(l(`/dashboard/runs?id=${runId}`));
    });
  };

  return (
    <dialog ref={dialog} class="ap-dialog" aria-labelledby="run-title" onClose={onClose}>
      <form onSubmit={start}>
        <h2 id="run-title">{t('Run version {version}', { version: workflow.versions[0]?.version ?? '' })}</h2>
        <div class="field">
          <label class="label" for="run-input">{t('Input (JSON, optional)')}</label>
          <textarea
            id="run-input"
            name="input"
            class="textarea mono"
            rows={4}
            placeholder={'{"name": "Ana"}'}
            aria-invalid={inputError ? 'true' : undefined}
            aria-describedby={inputError ? 'run-input-error' : undefined}
          />
          {inputError && <p class="ap-step-error" id="run-input-error">{inputError}</p>}
        </div>
        <div class="field">
          <label class="label" for="run-budget">{t('Budget in USD (optional)')}</label>
          <input id="run-budget" name="budget" class="input" type="number" min="0.01" step="0.01" placeholder="1.00" />
          <p class="ap-hint">{t('The run stops before a model call that would go over it.')}</p>
        </div>
        {error && <ErrorNote i18n={i18n} error={error} />}
        <div class="ap-actions">
          <button class="btn btn-accent" disabled={busy}>{t('Start run')}</button>
          <button type="button" class="btn btn-ghost" onClick={() => dialog.current?.close()}>{t('Close')}</button>
        </div>
      </form>
    </dialog>
  );
}

function Editor({ i18n, workspace, workflow, reload }: Ready & { workflow: WorkflowDetail; reload: () => Promise<void> }) {
  const { t, l } = i18n;
  const canEdit = workspace.role !== 'VIEWER';
  const isEmpty = !workflow.draftScene?.elements.length;
  const scene = useRef<Scene | null>(workflow.draftScene);
  const [steps, setSteps] = useState<Step[]>(() =>
    isEmpty
      ? starterSteps({ trigger: t('Start'), agent: t('AI agent'), output: t('Output') })
      : parseScene(workflow.draftScene as Scene),
  );
  // A new workflow can be saved as it is, but only real edits are worth a warning.
  const [unsaved, setUnsaved] = useState(isEmpty);
  const [edited, setEdited] = useState(false);
  const [problems, setProblems] = useState<CompileProblem[]>([]);
  const [notice, setNotice] = useState('');
  const [running, setRunning] = useState(false);
  const { busy, error, run } = useAction(i18n);
  const [adding, setAdding] = useState<NodeType>('agent');
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!edited) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [edited]);

  const edit = (next: Step[]) => {
    setSteps(next);
    setUnsaved(true);
    setEdited(true);
    setNotice('');
  };
  const patch = (id: string, change: Partial<Step>) =>
    edit(steps.map((step) => (step.id === id ? { ...step, ...change } : step)));
  const remove = (id: string) =>
    edit(
      steps
        .filter((step) => step.id !== id)
        .map((step) => ({ ...step, next: step.next.filter((item) => item.to !== id) })),
    );
  const add = () => {
    const id = newId();
    const step: Step = { id, type: adding, name: t(NODE_LABELS[adding]), config: { ...NEW_CONFIG[adding] }, next: [] };
    const end = adding === 'output' ? -1 : steps.findIndex((item) => item.type === 'output');
    edit(end < 0 ? [...steps, step] : [...steps.slice(0, end), step, ...steps.slice(end)]);
    requestAnimationFrame(() => document.getElementById(`${id}-name`)?.focus());
  };

  const markSaved = (saved: Scene) => {
    scene.current = saved;
    setUnsaved(false);
    setEdited(false);
  };

  /** The backend keeps the drawing even when it has problems, so those are shown next to each step. */
  async function save(): Promise<boolean> {
    const next = buildScene(steps, scene.current);
    try {
      await api.saveDraft(workflow.id, next);
      setProblems([]);
    } catch (reason) {
      const { code, details } = reason as ApiError;
      if (code !== 'WORKFLOW_INVALID' || !details) throw reason;
      markSaved(next);
      setProblems(details);
      setNotice(t('Draft saved. Fix the marked steps before publishing.'));
      return false;
    }
    markSaved(next);
    setNotice(t('Draft saved.'));
    return true;
  }

  const publish = async () => {
    if (!(await save())) return;
    const { version } = await api.publish(workflow.id);
    setNotice(t('Version {version} published.', { version }));
    await reload();
  };

  const importFile = async (chosen: File) => {
    let imported: Step[] = [];
    let parsed: Scene | undefined;
    try {
      parsed = JSON.parse(await chosen.text()) as Scene;
      imported = parseScene(parsed);
    } catch {
      /* handled below */
    }
    if (!parsed || imported.length === 0) {
      setNotice(t('That file has no workflow steps. Shapes need a node type in their custom data.'));
      return;
    }
    scene.current = parsed;
    setProblems([]);
    edit(imported);
  };

  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(buildScene(steps, scene.current), null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${workflow.name.replace(/[^\p{L}\p{N}]+/gu, '-')}.excalidraw`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const problemIds = new Set(problems.map((item) => item.sourceElementId));
  const describe = (item: CompileProblem) => t(PROBLEMS[item.code] ?? item.message);
  const general = problems.filter((item) => !steps.some((step) => step.id === item.sourceElementId));
  const latest = workflow.versions[0];

  return (
    <>
      <a class="ap-back" href={l('/dashboard/workflows')}>
        <ArrowLeft size={15} /> {t('All workflows')}
      </a>
      <PageHead
        title={workflow.name}
        sub={latest ? t('Version {version} is live', { version: latest.version }) : t('Not published yet')}
      >
        {canEdit && (
          <>
            <button type="button" class="btn btn-ghost" disabled={busy || !unsaved} onClick={() => void run(save)}>
              {t('Save draft')}
            </button>
            <button type="button" class={`btn ${latest ? 'btn-ghost' : 'btn-accent'}`} disabled={busy} onClick={() => void run(publish)}>
              {t('Publish')}
            </button>
            {latest && (
              <button type="button" class="btn btn-accent" onClick={() => setRunning(true)}>
                <Play size={15} /> {t('Run')}
              </button>
            )}
          </>
        )}
      </PageHead>

      <div role="status">{notice && <p class="ap-note">{notice}</p>}</div>
      {error && <ErrorNote i18n={i18n} error={error} />}
      {general.length > 0 && <ErrorNote i18n={i18n} error={[...new Set(general.map(describe))].join(' ')} />}

      <div class="ap-editor">
        {/* Locked while saving, so what is shown is always what was saved. */}
        <fieldset class="ap-editor-steps" disabled={!canEdit || busy}>
          <legend class="sr-only">{t('Steps')}</legend>
          <ol>
            {steps.map((step) => (
              <li key={step.id} class={problemIds.has(step.id) ? 'problem' : ''}>
                <div class="ap-editor-head">
                  <span class={`ap-pill${step.type === 'trigger' ? ' accent' : ''}`}>{t(NODE_LABELS[step.type])}</span>
                  <button
                    type="button"
                    class="ap-icon-btn"
                    aria-label={t('Delete {name}', { name: step.name || t(NODE_LABELS[step.type]) })}
                    onClick={() => remove(step.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                {problems
                  .filter((item) => item.sourceElementId === step.id)
                  .map((item) => (
                    <p key={item.code} class="ap-step-error">{describe(item)}</p>
                  ))}
                <div class="field">
                  <label class="label" for={`${step.id}-name`}>{t('Step name')}</label>
                  <input
                    id={`${step.id}-name`}
                    class="input"
                    value={step.name}
                    onInput={(event) => patch(step.id, { name: event.currentTarget.value })}
                  />
                </div>
                <StepFields i18n={i18n} step={step} onChange={(change) => patch(step.id, change)} />
                <StepConnections i18n={i18n} step={step} steps={steps} onChange={(change) => patch(step.id, change)} />
              </li>
            ))}
          </ol>
          {canEdit && (
            <div class="ap-add">
              <label class="sr-only" for="add-type">{t('Step type')}</label>
              <select id="add-type" class="select" value={adding} onChange={(event) => setAdding(event.currentTarget.value as NodeType)}>
                {(Object.keys(NODE_LABELS) as NodeType[]).map((type) => (
                  <option key={type} value={type}>{t(NODE_LABELS[type])}</option>
                ))}
              </select>
              <button type="button" class="btn btn-ghost" onClick={add}>
                <Plus size={15} /> {t('Add step')}
              </button>
            </div>
          )}
        </fieldset>

        <aside class="ap-editor-side">
          <WorkflowPreview t={t} steps={steps} problems={problemIds} />
          <div class="ap-actions">
            {canEdit && (
              <button type="button" class="btn btn-quiet btn-sm" disabled={busy} onClick={() => file.current?.click()}>
                {t('Import .excalidraw')}
              </button>
            )}
            <button type="button" class="btn btn-quiet btn-sm" onClick={exportFile}>
              {t('Export .excalidraw')}
            </button>
            <input
              ref={file}
              type="file"
              hidden
              accept=".excalidraw,.json"
              onChange={(event) => {
                const chosen = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (chosen) void importFile(chosen);
              }}
            />
          </div>
        </aside>
      </div>
      {running && <RunDialog i18n={i18n} workflow={workflow} onClose={() => setRunning(false)} />}
    </>
  );
}

export function WorkflowEditor(props: Ready & { id: string }) {
  const { data, error, reload } = useLoad(() => api.workflow(props.id), [props.id]);
  if (!data) {
    return error ? <ErrorNote i18n={props.i18n} error={error} retry={() => void reload()} /> : <Loading t={props.i18n.t} />;
  }
  return <Editor {...props} workflow={data} reload={reload} />;
}
