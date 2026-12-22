import { ArrowRight, Check, KeyRound, Network, Plus } from 'lucide-preact';
import type { AppI18n, LangProps } from '../../../i18n/app';
import { api, type Project, type WorkflowSummary } from '../../../lib/api';
import { firstRunProgress, type FirstRunStep } from '../../../lib/onboarding';
import { WeekChart } from './activity';
import { ApprovalList } from './approvals';
import { ModelMeters } from './meters';
import { Block, LoadState, PageHead, WithWorkspace, formatCost, useLoad, type Ready } from './ui';

const SHOWN_WORKFLOWS = 4;

type Progress = { workflows: WorkflowSummary[]; hasRuns: boolean; hasProvider: boolean };

const STEPS: { step: FirstRunStep; label: string }[] = [
  { step: 'create', label: 'Create workflow' },
  { step: 'publish', label: 'Publish version' },
  { step: 'run', label: 'Start run' },
];

/** Before the first run: one main action, chosen by what the workspace already has. */
function FirstRun({ i18n, data, canEdit }: { i18n: AppI18n; data: Progress; canEdit: boolean }) {
  const { t, l } = i18n;
  if (!canEdit) {
    return (
      <section class="ap-section ap-first-run" aria-labelledby="first-run">
        <h2 id="first-run">{t('No runs yet')}</h2>
        <p class="ap-hint">{t('A workspace editor can start the first run.')}</p>
      </section>
    );
  }
  const { step, workflowId, done } = firstRunProgress(data.workflows);
  const href = workflowId ? `/dashboard/workflows?id=${workflowId}` : '/dashboard/workflows#wf-name';
  const current = STEPS.find((item) => item.step === step)!;
  return (
    <section class="ap-section ap-first-run" aria-labelledby="first-run">
      <h2 id="first-run">{t('Run your first workflow')}</h2>
      <ol class="ap-setup">
        {STEPS.map((item, index) => {
          const finished = done.includes(item.step);
          return (
            <li key={item.step} class={finished ? 'done' : ''} aria-current={item.step === step ? 'step' : undefined}>
              <span class="ap-setup-mark">{finished ? <Check size={14} aria-label={t('Done')} /> : index + 1}</span>
              <span>{t(item.label)}</span>
            </li>
          );
        })}
      </ol>
      <div class="ap-actions ap-first-action">
        <a class="btn btn-accent" href={l(href)}>
          {t(current.label)} <ArrowRight size={15} />
        </a>
        {/* Only the run needs a model, and even then a workflow without agent steps runs without one. */}
        {step === 'run' && !data.hasProvider && (
          <a class="btn btn-ghost" href={l('/user/settings#providers')}>
            <KeyRound size={15} /> {t('Add a model provider')}
          </a>
        )}
      </div>
    </section>
  );
}

function Usage({ i18n, workspace }: Pick<Ready, 'i18n' | 'workspace'>) {
  const { t, l } = i18n;
  const usage = useLoad(() => api.usage(workspace.id), [workspace.id], 60_000);
  return (
    <section class="ap-split" aria-labelledby="usage-title" aria-busy={usage.data === undefined && usage.error === undefined}>
      <div>
        <h2 id="usage-title">{t('AI agents usage')}</h2>
        <LoadState i18n={i18n} state={usage}>
          {({ models }) =>
            models.length === 0 ? (
              <p class="ap-none">{t('No usage yet')}</p>
            ) : (
              <>
                <p class="ap-hint">{t('Share of model calls this month')}</p>
                <ModelMeters models={models} limit={3} />
              </>
            )
          }
        </LoadState>
      </div>
      {/* Cost only appears once something was measured. */}
      {usage.data && usage.data.models.length > 0 && (
        <div>
          <h2>{t('Model cost this month')}</h2>
          <p class="ap-figure">{formatCost(usage.data.models.reduce((sum, item) => sum + Number(item.cost), 0))} USD</p>
          <a href={l('/dashboard/usage')} class="btn btn-soft btn-sm">
            {t('See usage')}
          </a>
        </div>
      )}
    </section>
  );
}

function Projects({ i18n, projects, workflows }: { i18n: AppI18n; projects: Project[]; workflows: WorkflowSummary[] }) {
  const { t, l } = i18n;
  return (
    <>
      {projects.length === 0 && <p class="ap-none">{t('No projects yet')}</p>}
      <ul class="ap-cards">
        {projects.map((project) => {
          const own = workflows.filter((item) => item.projectId === project.id);
          const hidden = own.length - SHOWN_WORKFLOWS;
          return (
            <li key={project.id}>
              <h3>{project.name}</h3>
              {project.description && <p>{project.description}</p>}
              <div class="ap-pills">
                {own.slice(0, SHOWN_WORKFLOWS).map((item) => (
                  <a key={item.id} class="ap-pill accent" href={l(`/dashboard/workflows?id=${item.id}`)}>
                    <Network size={12} aria-hidden="true" /> <span>{item.name}</span>
                  </a>
                ))}
                {hidden > 0 && (
                  <a class="ap-pill" href={l('/dashboard/workflows')}>
                    {t('{count} more', { count: hidden })}
                  </a>
                )}
                {own.length === 0 && <span class="ap-pill">{t('No workflows yet')}</span>}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/**
 * Each block loads on its own, so a failing read (usage, say) never hides the
 * next step. Pending approvals stay first.
 */
function Overview({ i18n, workspace }: Ready) {
  const { t, l } = i18n;
  const canEdit = workspace.role !== 'VIEWER';
  const approvals = useLoad(() => api.approvals(workspace.id, 'PENDING'), [workspace.id], 15_000);
  const projects = useLoad(() => api.projects(workspace.id).then(({ data }) => data), [workspace.id], 60_000);
  const progress = useLoad(
    async (): Promise<Progress> => {
      const [workflows, runs, providers] = await Promise.all([
        api.workflows(workspace.id),
        api.runs(workspace.id, { limit: 1 }),
        // Provider keys belong to the person and only decide a hint, so a failure hides nothing.
        api.providers().catch(() => ({ data: [{}] })),
      ]);
      return { workflows: workflows.data, hasRuns: runs.data.length > 0, hasProvider: providers.data.length > 0 };
    },
    [workspace.id],
    15_000,
  );
  const waiting = (approvals.data?.data.length ?? 0) > 0 || approvals.error !== undefined;

  return (
    <>
      <PageHead title={workspace.name} />

      {waiting && (
        <Block i18n={i18n} state={approvals} id="waiting" title={t('Waiting for you')}>
          {({ data }) => <ApprovalList i18n={i18n} items={data} canDecide={canEdit} onChange={approvals.reload} />}
        </Block>
      )}

      <div aria-busy={progress.data === undefined && progress.error === undefined}>
        <LoadState i18n={i18n} state={progress}>
          {(data) =>
            data.hasRuns ? (
              <>
                <WeekChart i18n={i18n} workspace={workspace} />
                <Usage i18n={i18n} workspace={workspace} />
              </>
            ) : (
              <FirstRun i18n={i18n} data={data} canEdit={canEdit} />
            )
          }
        </LoadState>
      </div>

      <Block
        i18n={i18n}
        state={projects}
        id="projects"
        title={t('Current projects')}
        actions={
          canEdit && (
            <a href={l('/get-started')} class="btn btn-soft btn-sm">
              <Plus size={15} /> {t('New project')}
            </a>
          )
        }
      >
        {(data) => <Projects i18n={i18n} projects={data} workflows={progress.data?.workflows ?? []} />}
      </Block>
    </>
  );
}

export default function OverviewView({ lang }: LangProps) {
  return <WithWorkspace lang={lang}>{(ready) => <Overview {...ready} />}</WithWorkspace>;
}
