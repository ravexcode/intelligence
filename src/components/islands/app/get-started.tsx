import { useEffect, useRef, useState } from 'preact/hooks';
import { LoaderCircle } from 'lucide-preact';
import { appI18n, type LangProps } from '../../../i18n/app';
import { api, type Workspace } from '../../../lib/api';
import { addWorkspace, loadSession, selectWorkspace } from '../../../lib/session';
import { ErrorNote, Loading, useAction, useLoad } from './ui';

const STEPS = 5;
const NAME_MAX = 100;
const DESCRIPTION_MAX = 500;

/** Guided creation of a project, with its workspace and first workflow when needed. */
export default function GetStarted({ lang }: LangProps) {
  const i18n = appI18n(lang);
  const { t, l } = i18n;
  const session = useLoad(loadSession, []);
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [workspaceName, setWorkspaceName] = useState('');
  const [workflowName, setWorkflowName] = useState('');
  const [chosen, setChosen] = useState('');
  const [added, setAdded] = useState<Workspace>();
  const [missing, setMissing] = useState(false);
  const launch = useAction(i18n);
  // What already exists, so a retry after a failed request does not create it twice.
  const project = useRef<{ key: string; id: string } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    if (moved.current) (document.getElementById('gs-field') ?? heading.current)?.focus();
    moved.current = true;
  }, [step]);

  if (session.error) {
    return <ErrorNote i18n={i18n} error={session.error} retry={() => void session.reload()} />;
  }
  if (!session.data) return <Loading t={t} />;

  // Viewers cannot create projects, so those workspaces are not offered.
  const workspaces = [...session.data.workspaces, ...(added ? [added] : [])].filter((item) => item.role !== 'VIEWER');
  const workspace =
    workspaces.find((item) => item.id === chosen) ??
    workspaces.find((item) => item.id === session.data?.workspace?.id) ??
    workspaces[0];

  const go = (next: number) => {
    setMissing(false);
    setStep(next);
  };

  const create = async () => {
    let target = workspace;
    if (!target) {
      target = await addWorkspace(workspaceName.trim());
      setAdded(target);
    }
    const body = { name: name.trim(), ...(description.trim() ? { description: description.trim() } : {}) };
    const key = JSON.stringify([target.id, body]);
    if (project.current?.key !== key) {
      project.current = { key, id: (await api.createProject(target.id, body)).id };
    }
    let path = '/dashboard';
    if (workflowName.trim()) {
      const { id } = await api.createWorkflow(target.id, workflowName.trim(), project.current.id);
      path = `/dashboard/workflows?id=${id}`;
    }
    selectWorkspace(target.id, path);
  };

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (launch.busy) return;
    const empty = (step === 2 && !name.trim()) || (step === 4 && !workspace && !workspaceName.trim());
    if (empty) {
      setMissing(true);
      document.getElementById('gs-field')?.focus();
      return;
    }
    if (step < STEPS) go(step + 1);
    else void launch.run(create);
  };

  const invalid = missing ? { 'aria-invalid': 'true' as const, 'aria-describedby': 'gs-error' } : {};
  const errorText = (text: string) => missing && <p class="ap-step-error" id="gs-error">{text}</p>;
  const title = [
    t('Welcome to Intelligence'),
    t('What are we building?'),
    t('Describe your vision'),
    t('Workspace and first workflow'),
    t('Ready to launch'),
  ][step - 1];

  return (
    <form class="gs" noValidate onSubmit={submit} aria-labelledby="gs-title">
      <p class="sr-only" role="status">
        {t('Step {step} of {total}', { step, total: STEPS })}
      </p>
      <div class="gs-step" key={step}>
        <h1 id="gs-title" ref={heading} tabIndex={-1}>{title}</h1>

        {step === 1 && (
          <p class="gs-lede">{t('Create a project to keep related workflows together. It takes about a minute.')}</p>
        )}

        {step === 2 && (
          <div class="field">
            <label class="label" for="gs-field">{t('Project name')}</label>
            <input
              id="gs-field"
              name="name"
              class="input"
              required
              maxLength={NAME_MAX}
              autocomplete="off"
              value={name}
              onInput={(event) => {
                setName(event.currentTarget.value);
                setMissing(false);
              }}
              {...invalid}
            />
            {errorText(t('Enter a project name.'))}
          </div>
        )}

        {step === 3 && (
          <div class="field">
            <label class="label" for="gs-field">{t('Description (optional)')}</label>
            <textarea
              id="gs-field"
              name="description"
              class="textarea"
              rows={5}
              maxLength={DESCRIPTION_MAX}
              aria-describedby="gs-hint"
              value={description}
              onInput={(event) => setDescription(event.currentTarget.value)}
            />
            <p class="ap-hint" id="gs-hint">{t('The goal of the project, in a sentence or two.')}</p>
          </div>
        )}

        {step === 4 && (
          <>
            {workspace ? (
              <div class="field">
                <label class="label" for="gs-field">{t('Workspace')}</label>
                <select
                  id="gs-field"
                  name="workspace"
                  class="select"
                  value={workspace.id}
                  onChange={(event) => setChosen(event.currentTarget.value)}
                >
                  {workspaces.map((item) => (
                    <option key={item.id} value={item.id}>{item.name}</option>
                  ))}
                </select>
              </div>
            ) : (
              <div class="field">
                <label class="label" for="gs-field">{t('Workspace name')}</label>
                <input
                  id="gs-field"
                  name="workspace"
                  class="input"
                  required
                  maxLength={NAME_MAX}
                  autocomplete="organization"
                  value={workspaceName}
                  onInput={(event) => {
                    setWorkspaceName(event.currentTarget.value);
                    setMissing(false);
                  }}
                  {...invalid}
                />
                {errorText(t('Enter a workspace name.'))}
                <p class="ap-hint">{t('Your team shares its projects, runs and approvals here.')}</p>
              </div>
            )}
            <div class="field">
              <label class="label" for="gs-workflow">{t('First workflow (optional)')}</label>
              <input
                id="gs-workflow"
                name="workflow"
                class="input"
                maxLength={NAME_MAX}
                autocomplete="off"
                aria-describedby="gs-workflow-hint"
                value={workflowName}
                onInput={(event) => setWorkflowName(event.currentTarget.value)}
              />
              <p class="ap-hint" id="gs-workflow-hint">{t('It opens in the editor with three steps ready.')}</p>
            </div>
          </>
        )}

        {step === 5 && (
          <div class="gs-review">
            <h2>{name.trim()}</h2>
            {description.trim() && <p>{description.trim()}</p>}
            <dl>
              <div>
                <dt>{t('Workspace')}</dt>
                <dd>{workspace?.name ?? workspaceName.trim()}</dd>
              </div>
              <div>
                <dt>{t('First workflow')}</dt>
                <dd>{workflowName.trim() || t('None yet')}</dd>
              </div>
            </dl>
          </div>
        )}

        {launch.error && step === STEPS && <ErrorNote i18n={i18n} error={launch.error} />}

        <div class="gs-actions">
          {step > 1 && (
            <button type="button" class="btn btn-soft" disabled={launch.busy} onClick={() => go(step - 1)}>
              {t('Back')}
            </button>
          )}
          <button type="submit" class="btn btn-accent" disabled={launch.busy}>
            {launch.busy && <LoaderCircle size={16} class="ap-spin" />}
            {step === 1 && t('Start a new project')}
            {(step === 2 || step === 3) && t('Continue')}
            {step === 4 && t('Review your project')}
            {step === 5 && (launch.busy ? t('Creating…') : t('Launch'))}
          </button>
        </div>
        {step === 1 && session.data.workspace && (
          <a class="gs-skip" href={l('/dashboard')}>{t('Go to the dashboard')}</a>
        )}
      </div>

      <div class="gs-progress" aria-hidden="true">
        {Array.from({ length: STEPS }, (_, index) => (
          <span key={index} class={index + 1 === step ? 'now' : index + 1 < step ? 'past' : ''} />
        ))}
      </div>
    </form>
  );
}
