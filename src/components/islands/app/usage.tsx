import type { LangProps } from '../../../i18n/app';
import { api, type Usage as UsageReport } from '../../../lib/api';
import { ModelMeters } from './meters';
import { Empty, LoadStatus, PageHead, Status, WithWorkspace, formatCost, useLoad, type Ready } from './ui';

function Usage({ i18n, workspace }: Ready) {
  const { t } = i18n;
  const state = useLoad(() => api.usage(workspace.id), [workspace.id]);
  if (!state.data) {
    return (
      <>
        <PageHead title={t('Usage')} sub={t('Runs, tokens and model cost of the workspace.')} />
        <LoadStatus i18n={i18n} state={state} />
      </>
    );
  }
  return <UsageData i18n={i18n} data={state.data} />;
}

function UsageData({ i18n, data }: { i18n: Ready['i18n']; data: UsageReport }) {
  const { t, lang } = i18n;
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
    </>
  );
}

export default function UsageView({ lang }: LangProps) {
  return <WithWorkspace lang={lang}>{(ready) => <Usage {...ready} />}</WithWorkspace>;
}
