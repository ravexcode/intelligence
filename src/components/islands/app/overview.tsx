import { ArrowRight, Check, Plus } from 'lucide-preact';
import type { LangProps } from '../../../i18n/app';
import { api } from '../../../lib/api';
import { ApprovalList } from './approvals';
import { RunTable } from './runs';
import { ErrorNote, Loading, PageHead, WithWorkspace, formatCost, useLoad, type Ready } from './ui';

function Overview({ i18n, workspace }: Ready) {
  const { t, l } = i18n;
  const { data, error, reload } = useLoad(
    async () => {
      const [workflows, runs, approvals, usage, providers] = await Promise.all([
        api.workflows(workspace.id),
        api.runs(workspace.id, { limit: 6 }),
        api.approvals(workspace.id, 'PENDING'),
        api.usage(workspace.id),
        api.providers(),
      ]);
      return { workflows: workflows.data, runs: runs.data, approvals: approvals.data, usage, providers: providers.data };
    },
    [workspace.id],
    15_000,
  );

  if (!data) {
    return error ? <ErrorNote i18n={i18n} error={error} retry={() => void reload()} /> : <Loading t={t} />;
  }

  const count = (...statuses: string[]) =>
    data.usage.runs.filter((item) => statuses.includes(item.status)).reduce((sum, item) => sum + item.count, 0);
  const cost = data.usage.models.reduce((sum, item) => sum + Number(item.cost), 0);
  const stats = [
    { label: t('Workflows'), value: data.workflows.length, href: '/dashboard/workflows' },
    { label: t('Active runs'), value: count('QUEUED', 'RUNNING'), href: '/dashboard/runs' },
    { label: t('Waiting for you'), value: data.approvals.length, href: '/dashboard/approvals' },
    { label: t('Model cost this month'), value: formatCost(cost), href: '/dashboard/usage' },
  ];
  const published = data.workflows.some((item) => item.latestVersion !== null);
  const setup = [
    { label: t('Add a model provider key'), done: data.providers.length > 0, href: '/user/settings#providers' },
    { label: t('Create a workflow'), done: data.workflows.length > 0, href: '/dashboard/workflows' },
    { label: t('Publish it'), done: published, href: '/dashboard/workflows' },
    { label: t('Start the first run'), done: data.runs.length > 0, href: '/dashboard/workflows' },
  ];

  return (
    <>
      <PageHead title={workspace.name}>
        <a href={l('/dashboard/workflows')} class="btn btn-accent">
          <Plus size={16} /> {t('New workflow')}
        </a>
      </PageHead>
      {error !== undefined && <ErrorNote i18n={i18n} error={error} retry={() => void reload()} />}

      <ul class="ap-stats">
        {stats.map((stat) => (
          <li key={stat.label}>
            <a href={l(stat.href)}>
              <strong>{stat.value}</strong>
              <span>{stat.label}</span>
            </a>
          </li>
        ))}
      </ul>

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

      {data.approvals.length > 0 && (
        <section class="ap-section">
          <h2>{t('Waiting for you')}</h2>
          <ApprovalList i18n={i18n} items={data.approvals} canDecide={workspace.role !== 'VIEWER'} onChange={reload} />
        </section>
      )}

      {data.runs.length > 0 && (
        <section class="ap-section">
          <div class="ap-section-head">
            <h2>{t('Recent runs')}</h2>
            <a href={l('/dashboard/runs')}>{t('See all')}</a>
          </div>
          <RunTable i18n={i18n} runs={data.runs} />
        </section>
      )}
    </>
  );
}

export default function OverviewView({ lang }: LangProps) {
  return <WithWorkspace lang={lang}>{(ready) => <Overview {...ready} />}</WithWorkspace>;
}
