import { useEffect, useRef, useState } from 'preact/hooks';
import { ArrowLeft, Play, Plus, Trash2 } from 'lucide-preact';
import { api, compileProblems, type CompileProblem, type NodeType, type PublishResult, type Scene, type WorkflowDetail } from '../../../lib/api';
import {
  NODE_HEIGHT,
  NODE_WIDTH,
  buildScene,
  connectSteps,
  newId,
  parseScene,
  starterSteps,
  stepBoxes,
  type Boxes,
  type Point,
  type Step,
} from '../../../lib/scene';
import { NODE_LABELS } from './node-types';
import { StepConnections, StepFields } from './step-fields';
import { ErrorNote, Loading, PageHead, useAction, useLoad, type Ready } from './ui';
import { WorkflowCanvas, edgeKey } from './workflow-canvas';
import { OneTimeSecret, TriggerPanel, publishedTriggerText } from './triggers';

export const PROBLEMS: Record<string, string> = {
  MISSING_TRIGGER: 'Add a Start step.',
  MULTIPLE_TRIGGERS: 'Keep only one Start step.',
  MISSING_OUTPUT: 'Add an Output step.',
  INVALID_EDGE: 'Check where this step goes next.',
  UNREACHABLE_NODE: 'No other step leads here.',
  CYCLE: 'The steps form a loop. A workflow must move forward.',
  INVALID_CONFIG: 'Complete the fields of this step.',
  UNKNOWN_NODE_TYPE: 'This step type isn’t supported.',
  UNSUPPORTED_TRIGGER: 'Choose how this workflow starts: manual, on a schedule or from a webhook.',
  INVALID_CRON: 'Write a valid schedule: five cron fields in UTC, for example 0 9 * * 1-5.',
  INVALID_PARALLEL:
    'Parallel branches need two or more branches that all end in the same Join step, with one next step each and no approvals or outputs inside.',
  INVALID_SUBWORKFLOW: 'Choose a published workflow of this workspace without human approvals that doesn’t call this one back.',
};

const NEW_CONFIG: Record<NodeType, Record<string, unknown>> = {
  trigger: { event: 'manual' },
  agent: { prompt: '', model: '' },
  condition: { expression: '' },
  http: { method: 'GET', url: '' },
  human_approval: { message: '' },
  output: { name: 'result' },
  parallel: {},
  join: {},
  subworkflow: {},
};

/** What undo and redo move between. */
type Drawing = { steps: Step[]; boxes: Boxes };
const HISTORY = 100;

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
  const [drawing, setDrawing] = useState<Drawing>(() => {
    const steps = isEmpty
      ? starterSteps({ trigger: t('Start'), agent: t('AI agent'), output: t('Output') })
      : parseScene(workflow.draftScene as Scene);
    return { steps, boxes: stepBoxes(steps, workflow.draftScene) };
  });
  const { steps, boxes } = drawing;
  const history = useRef({ past: [] as Drawing[], future: [] as Drawing[], key: '' });
  /** Id of a step, or `edgeKey` of an arrow. */
  const [selected, setSelected] = useState('');
  const panel = useRef<HTMLFieldSetElement>(null);
  // A new workflow can be saved as it is, but only real edits are worth a warning.
  const [unsaved, setUnsaved] = useState(isEmpty);
  const [edited, setEdited] = useState(false);
  const [problems, setProblems] = useState<CompileProblem[]>([]);
  const [notice, setNotice] = useState('');
  const [secret, setSecret] = useState<{ url: string; secret: string } | null>(null);
  const [running, setRunning] = useState(false);
  const { busy, error, run } = useAction(i18n);
  const [adding, setAdding] = useState<NodeType>('agent');
  const file = useRef<HTMLInputElement>(null);
  // Saved agents a step can pin; a failed read only hides the choice.
  const agents = useLoad(() => api.agents(workspace.id).then(({ data }) => data), [workspace.id]);
  // Workflows a subworkflow step can run; never this one.
  const workflows = useLoad(
    () => api.workflows(workspace.id).then(({ data }) => data.filter((item) => item.id !== workflow.id)),
    [workspace.id, workflow.id],
  );
  // Remounts the canvas, so it fits the imported drawing.
  const [imports, setImports] = useState(0);

  useEffect(() => {
    if (!edited) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [edited]);

  const show = (next: Drawing) => {
    setDrawing(next);
    setUnsaved(true);
    setEdited(true);
    setNotice('');
  };
  /** Consecutive changes with the same key, such as typing in one field, undo together. */
  const edit = (change: Partial<Drawing>, key = '') => {
    const { past } = history.current;
    const grouped = key !== '' && key === history.current.key;
    history.current = { past: grouped ? past : [...past.slice(1 - HISTORY), drawing], future: [], key };
    show({ ...drawing, ...change });
  };
  const undo = () => {
    const { past, future } = history.current;
    const previous = past.at(-1);
    if (!previous) return;
    history.current = { past: past.slice(0, -1), future: [drawing, ...future], key: '' };
    show(previous);
  };
  const redo = () => {
    const { past, future } = history.current;
    const [next, ...rest] = future;
    if (!next) return;
    history.current = { past: [...past, drawing], future: rest, key: '' };
    show(next);
  };
  const patch = (id: string, change: Partial<Step>) =>
    edit(
      { steps: steps.map((step) => (step.id === id ? { ...step, ...change } : step)) },
      change.next ? '' : `${id}-${change.config ? 'config' : 'name'}`,
    );
  /** Removes a step with its arrows, or one arrow. */
  const remove = (key: string) => {
    // Undo may have already removed what was selected.
    if (!steps.some((step) => step.id === key || step.next.some((item) => edgeKey(step.id, item) === key))) return;
    edit({
      steps: steps
        .filter((step) => step.id !== key)
        .map((step) => ({ ...step, next: step.next.filter((item) => item.to !== key && edgeKey(step.id, item) !== key) })),
    });
    setSelected('');
  };
  const add = (type: NodeType, center?: Point) => {
    const id = newId();
    const step: Step = { id, type, name: t(NODE_LABELS[type]), config: { ...NEW_CONFIG[type] }, next: [] };
    const end = type === 'output' ? -1 : steps.findIndex((item) => item.type === 'output');
    const drawn = steps.map((item) => boxes.get(item.id)!);
    const bottom = drawn.reduce((low, box) => (box.y + box.height > low.y + low.height ? box : low), drawn[0] ?? { x: 0, y: -120, width: 0, height: 64 });
    const point = center
      ? { x: Math.round(center.x - NODE_WIDTH / 2), y: Math.round(center.y - NODE_HEIGHT / 2) }
      : { x: bottom.x, y: bottom.y + bottom.height + 56 };
    edit({
      steps: end < 0 ? [...steps, step] : [...steps.slice(0, end), step, ...steps.slice(end)],
      boxes: new Map(boxes).set(id, { ...point, width: NODE_WIDTH, height: NODE_HEIGHT }),
    });
    setSelected(id);
    return id;
  };
  const connect = (from: string, to: string, branch?: string) => {
    const next = connectSteps(steps, from, to, branch);
    if (next !== steps) edit({ steps: next });
  };

  const focusName = (id: string) => requestAnimationFrame(() => document.getElementById(`${id}-name`)?.focus());
  // Scrolls only the step list, so choosing a step never moves the canvas away.
  useEffect(() => {
    const card = document.getElementById(`${selected}-card`);
    const list = panel.current;
    if (!card || !list || list.contains(document.activeElement)) return;
    list.scrollTop += card.getBoundingClientRect().top - list.getBoundingClientRect().top;
  }, [selected]);

  const markSaved = (saved: Scene) => {
    scene.current = saved;
    setUnsaved(false);
    setEdited(false);
  };

  /** The backend keeps the drawing even when it has problems, so those are shown next to each step. */
  async function save(): Promise<boolean> {
    const next = buildScene(steps, scene.current, boxes);
    try {
      await api.saveDraft(workflow.id, next);
      setProblems([]);
    } catch (reason) {
      const details = compileProblems(reason);
      if (!details) throw reason;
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
    let published: PublishResult;
    try {
      published = await api.publish(workflow.id);
    } catch (reason) {
      // Publishing also checks what the draft cannot, such as the pinned agent versions.
      const details = compileProblems(reason);
      if (!details) throw reason;
      setProblems(details);
      setNotice(t('Not published. Fix the marked steps first.'));
      return;
    }
    const webhook = published.trigger?.webhook;
    // The only response that carries the secret: keep it on screen until dismissed.
    if (webhook?.secret) setSecret({ url: webhook.url, secret: webhook.secret });
    setNotice(
      [t('Version {version} published.', { version: published.version }), publishedTriggerText(t, i18n.lang, published.trigger)].filter(Boolean).join(' '),
    );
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
    // Earlier steps belong to another file, so there is nothing to undo to.
    history.current = { past: [], future: [], key: '' };
    setSelected('');
    show({ steps: imported, boxes: stepBoxes(imported, parsed) });
    setImports((count) => count + 1);
  };

  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(buildScene(steps, scene.current, boxes), null, 2)], { type: 'application/json' }));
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
      {secret && <OneTimeSecret i18n={i18n} url={secret.url} secret={secret.secret} onDone={() => setSecret(null)} />}
      {error && <ErrorNote i18n={i18n} error={error} />}
      {general.length > 0 && <ErrorNote i18n={i18n} error={[...new Set(general.map(describe))].join(' ')} />}

      <div class="ap-editor">
        <div class="ap-editor-side">
          <WorkflowCanvas
            key={imports}
            t={t}
            steps={steps}
            boxes={boxes}
            problems={problemIds}
            selected={selected}
            editable={canEdit && !busy}
            canUndo={history.current.past.length > 0}
            canRedo={history.current.future.length > 0}
            onSelect={setSelected}
            onMove={(id, point, key) => edit({ boxes: new Map(boxes).set(id, { ...boxes.get(id)!, ...point }) }, key)}
            onAdd={add}
            onConnect={connect}
            onRemove={remove}
            onOpen={focusName}
            onTidy={() => edit({ boxes: stepBoxes(steps) })}
            onUndo={undo}
            onRedo={redo}
          />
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
        </div>
        {/* Locked while saving, so what is shown is always what was saved. */}
        <fieldset ref={panel} class="ap-editor-steps" disabled={!canEdit || busy} data-lenis-prevent>
          <legend class="sr-only">{t('Steps')}</legend>
          <ol>
            {steps.map((step) => (
              <li
                key={step.id}
                id={`${step.id}-card`}
                class={`${problemIds.has(step.id) ? 'problem' : ''}${selected === step.id ? ' selected' : ''}`}
                onFocusIn={() => setSelected(step.id)}
              >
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
                <StepFields
                  i18n={i18n}
                  step={step}
                  agents={agents.data ?? []}
                  workflows={workflows.data ?? []}
                  onChange={(change) => patch(step.id, change)}
                />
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
              <button type="button" class="btn btn-ghost" onClick={() => focusName(add(adding))}>
                <Plus size={15} /> {t('Add step')}
              </button>
            </div>
          )}
        </fieldset>

      </div>
      {latest && <TriggerPanel i18n={i18n} workflowId={workflow.id} canRotate={workspace.role === 'OWNER' || workspace.role === 'ADMIN'} version={latest.version} />}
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
