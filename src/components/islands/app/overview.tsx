import { ArrowRight, Check, Network, Plus } from 'lucide-preact';
import type { LangProps } from '../../../i18n/app';
import { api } from '../../../lib/api';
import { WeekChart } from './activity';
import { ApprovalList } from './approvals';
import { ModelMeters } from './meters';
import { ErrorNote, Loading, PageHead, WithWorkspace, formatCost, useLoad, type Ready } from './ui';

const SHOWN_WORKFLOWS = 4;

function Overview({ i18n, workspace }: Ready) {
  const { t, l } = i18n;
  const { data, error, reload } = useLoad(
    async () => {
      const [projects, workflows, runs, approvals, usage, providers] = await Promise.all([
        api.projects(workspace.id),
        api.workflows(workspace.id),
        api.runs(workspace.id, { limit: 1 }),
        api.approvals(workspace.id, 'PENDING'),
        api.usage(workspace.id),
        api.providers(),
      ]);
      return {
        projects: projects.data,
        workflows: workflows.data,
        hasRuns: runs.data.length > 0,
        approvals: approvals.data,
        models: usage.models,
        hasProvider: providers.data.length > 0,
      };
    },
    [workspace.id],
    15_000,
  );

  if (!data) {
    return error ? <ErrorNote i18n={i18n} error={error} retry={() => void reload()} /> : <Loading t={t} />;
  }

  const canEdit = workspace.role !== 'VIEWER';
  const cost = data.models.reduce((sum, item) => sum + Number(item.cost), 0);
  const setup = [
    { label: t('Add a model provider key'), done: data.hasProvider, href: '/user/settings#providers' },
    { label: t('Create a workflow'), done: data.workflows.length > 0, href: '/dashboard/workflows' },
    { label: t('Publish it'), done: data.workflows.some((item) => item.latestVersion !== null), href: '/dashboard/workflows' },
    { label: t('Start the first run'), done: data.hasRuns, href: '/dashboard/workflows' },
  ];

  return (
    <>
      <PageHead title={workspace.name} />
      {error !== undefined && <ErrorNote i18n={i18n} error={error} retry={() => void reload()} />}

      {data.approvals.length > 0 && (
        <section class="ap-section">
          <h2>{t('Waiting for you')}</h2>
          <ApprovalList i18n={i18n} items={data.approvals} canDecide={canEdit} onChange={reload} />
        </section>
      )}

      <WeekChart i18n={i18n} workspace={workspace} />

      <div class="ap-split">
        <section>
          <h2>{t('AI agents usage')}</h2>
          <p class="ap-hint">{t('Share of model calls this month')}</p>
          {data.models.length === 0 && <p class="ap-none">{t('No usage yet')}</p>}
          <ModelMeters models={data.models} limit={3} />
        </section>
        <section>
          <h2>{t('Model cost this month')}</h2>
          <p class="ap-figure">{formatCost(cost)} USD</p>
          <a href={l('/dashboard/usage')} class="btn btn-soft btn-sm">
            {t('See usage')}
          </a>
        </section>
      </div>

      {setup.some((step) => !step.done) && (
        <section class="ap-section">
          <h2>{t('Get set up')}</h2>
          <ol class="ap-setup">
            {setup.map((step, index) => (
              <li key={step.label} class={step.done ? 'done' : ''}>
                <span class="ap-setup-mark">
                  {step.done ? <Check size={14} aria-label={t('Done')} /> : index + 1}
                </span>
                {step.done ? (
                  <span>{step.label}</span>
                ) : (
                  <a href={l(step.href)}>
                    {step.label} <ArrowRight size={15} />
                  </a>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      <section class="ap-section">
        <div class="ap-section-head">
          <h2>{t('Current projects')}</h2>
          {canEdit && (
            <a href={l('/get-started')} class="btn btn-soft btn-sm">
              <Plus size={15} /> {t('New project')}
            </a>
          )}
        </div>
        {data.projects.length === 0 && <p class="ap-none">{t('No projects yet')}</p>}
        <ul class="ap-cards">
          {data.projects.map((project) => {
            const workflows = data.workflows.filter((item) => item.projectId === project.id);
            const hidden = workflows.length - SHOWN_WORKFLOWS;
            return (
              <li key={project.id}>
                <h3>{project.name}</h3>
                {project.description && <p>{project.description}</p>}
                <div class="ap-pills">
                  {workflows.slice(0, SHOWN_WORKFLOWS).map((item) => (
                    <a key={item.id} class="ap-pill accent" href={l(`/dashboard/workflows?id=${item.id}`)}>
                      <Network size={12} aria-hidden="true" /> <span>{item.name}</span>
                    </a>
                  ))}
                  {hidden > 0 && (
                    <a class="ap-pill" href={l('/dashboard/workflows')}>
                      {t('{count} more', { count: hidden })}
                    </a>
                  )}
                  {workflows.length === 0 && <span class="ap-pill">{t('No workflows yet')}</span>}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

export default function OverviewView({ lang }: LangProps) {
  return <WithWorkspace lang={lang}>{(ready) => <Overview {...ready} />}</WithWorkspace>;
}
