import type { LangProps } from '../../../i18n/app';
import { api, type PlatformLlmUsage, type Usage as UsageReport, type WorkspaceLimits } from '../../../lib/api';
import { AiPoolMeter } from './billing';
import { ModelMeters } from './meters';
import { Empty, LoadStatus, PageHead, Status, WithWorkspace, formatCost, useLoad, type Ready } from './ui';
import { BudgetMeter, canManageWorkspace, isLimits } from './workspace-settings';

function Usage({ i18n, workspace }: Ready) {
  const { t } = i18n;
  const state = useLoad(() => api.usage(workspace.id), [workspace.id]);
  // Limits are for owners and admins; a failed read only hides the meter.
  const limits = useLoad(() => (canManageWorkspace(workspace.role) ? api.limits(workspace.id) : Promise.resolve(null)), [workspace.id, workspace.role]);
  // AI pool on Intelligence's keys (any member can read billing); a failed read hides it.
  const ai = useLoad(() => api.billing(workspace.id).then((billing) => billing.platformLlm ?? null, () => null), [workspace.id]);
  if (!state.data) {
    return (
      <>
        <PageHead title={t('Usage')} sub={t('Runs, tokens and model cost of the workspace.')} />
        <LoadStatus i18n={i18n} state={state} />
      </>
    );
  }
  return <UsageData i18n={i18n} data={state.data} limits={isLimits(limits.data) ? limits.data : null} ai={ai.data ?? null} />;
}

type Totals = { calls: number; promptTokens: number; completionTokens: number; cost: string };

/** Cost by project or by agent, largest first; rows without one are named by `none`. */
function Breakdown({ i18n, title, rows, none }: { i18n: Ready['i18n']; title: string; rows: (Totals & { key: string; name: string | null })[]; none: string }) {
  const { t, lang } = i18n;
  const number = new Intl.NumberFormat(lang);
  if (rows.length === 0) return null;
  const sorted = [...rows].sort((a, b) => Number(b.cost) - Number(a.cost));
  return (
    <section class="ap-section">
      <h2>{title}</h2>
      <div class="ap-table-wrap">
        <table class="ap-table">
          <thead>
            <tr>
              <th scope="col">{t('Name')}</th>
              <th scope="col" class="num">{t('Calls')}</th>
              <th scope="col" class="num">{t('Tokens')}</th>
              <th scope="col" class="num">{t('Cost')}</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((row) => (
              <tr key={row.key}>
                <th scope="row">{row.name ?? none}</th>
                <td class="num" data-label={t('Calls')}>{number.format(row.calls)}</td>
                <td class="num" data-label={t('Tokens')}>{number.format(row.promptTokens + row.completionTokens)}</td>
                <td class="num" data-label={t('Cost')}>{formatCost(row.cost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function UsageData({ i18n, data, limits, ai }: { i18n: Ready['i18n']; data: UsageReport; limits: WorkspaceLimits | null; ai: PlatformLlmUsage | null }) {
  const { t, lang, l } = i18n;
  const number = new Intl.NumberFormat(lang);
  const { models } = data;
  const sum = (value: (item: (typeof models)[number]) => number) =>
    models.reduce((total, item) => total + value(item), 0);
  const compact = new Intl.NumberFormat(lang, { notation: 'compact', maximumFractionDigits: 1 });
  const figures = [
    { label: t('Cost'), value: formatCost(sum((item) => Number(item.cost))) },
    { label: t('Runs'), value: number.format(data.runs.reduce((total, item) => total + item.count, 0)) },
    { label: t('Tokens'), value: compact.format(sum((item) => item.promptTokens + item.completionTokens)) },
  ];
  return (
    <>
      <PageHead title={t('Usage')} sub={t('Since {date}', { date: new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(data.since)) })} />
      {limits && (
        <section class="ap-section">
          <h2>{t('Monthly budget')}</h2>
          <BudgetMeter i18n={i18n} limits={limits} />
          <p class="ap-hint">
            <a href={l('/dashboard/settings#limits')}>{t('Change the limit')}</a>
          </p>
        </section>
      )}
      {ai && (ai.poolUsd > 0 || ai.spentUsd > 0) && (
        <section class="ap-section">
          <h2>{t('Included AI credits')}</h2>
          <AiPoolMeter i18n={i18n} usage={ai} />
        </section>
      )}
      {data.runs.length === 0 && data.models.length === 0 && (
        <Empty title={t('No usage yet')}>
          <p>{t('Runs, tokens and model cost appear here after the first run.')}</p>
        </Empty>
      )}
      {data.runs.length + data.models.length > 0 && (
        <dl class="ap-figures">
          {figures.map((item) => (
            <div key={item.label}>
              <dt>{item.label}</dt>
              <dd class="ap-figure">{item.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {data.runs.length > 0 && (
        <section class="ap-section">
          <h2>{t('Runs')}</h2>
          <ul class="ap-pills">
            {data.runs.map((item) => (
              <li key={item.status} class="ap-pill big">
                <Status value={item.status} t={t} /> <strong>{number.format(item.count)}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
      {data.models.length > 0 && (
        <section class="ap-section">
          <h2>{t('Models')}</h2>
          <p class="ap-hint">{t('Share of model calls this month')}</p>
          <ModelMeters models={data.models} />
          <div class="ap-table-wrap">
            <table class="ap-table">
              <thead>
                <tr>
                  <th scope="col">{t('Model')}</th>
                  <th scope="col" class="num">{t('Calls')}</th>
                  <th scope="col" class="num">{t('Input tokens')}</th>
                  <th scope="col" class="num">{t('Output tokens')}</th>
                  <th scope="col" class="num">{t('Cost')}</th>
                </tr>
              </thead>
              <tbody>
                {data.models.map((item) => (
                  <tr key={`${item.provider}/${item.model}`}>
                    <th scope="row">
                      {item.model} <small>{item.provider}</small>
                    </th>
                    <td class="num" data-label={t('Calls')}>{number.format(item.calls)}</td>
                    <td class="num" data-label={t('Input tokens')}>{number.format(item.promptTokens)}</td>
                    <td class="num" data-label={t('Output tokens')}>{number.format(item.completionTokens)}</td>
                    <td class="num" data-label={t('Cost')}>{formatCost(item.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <Breakdown
        i18n={i18n}
        title={t('By project')}
        none={t('No project')}
        rows={(data.projects ?? []).map((row) => ({ ...row, key: row.projectId ?? '-', name: row.name }))}
      />
      <Breakdown
        i18n={i18n}
        title={t('By agent')}
        none={t('Steps without a saved agent')}
        rows={(data.agents ?? []).map((row) => ({ ...row, key: row.agentId ?? '-', name: row.name }))}
      />
    </>
  );
}

export default function UsageView({ lang }: LangProps) {
  return <WithWorkspace lang={lang}>{(ready) => <Usage {...ready} />}</WithWorkspace>;
}
