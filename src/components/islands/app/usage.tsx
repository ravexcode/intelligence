import type { LangProps } from '../../../i18n/app';
import { api } from '../../../lib/api';
import { Empty, ErrorNote, Loading, PageHead, Status, WithWorkspace, formatCost, useLoad, type Ready } from './ui';

function Usage({ i18n, workspace }: Ready) {
  const { t, lang } = i18n;
  const { data, error, reload } = useLoad(() => api.usage(workspace.id), [workspace.id]);
  if (!data) {
    return error ? <ErrorNote i18n={i18n} error={error} retry={() => void reload()} /> : <Loading t={t} />;
  }
  const number = new Intl.NumberFormat(lang);
  return (
    <>
      <PageHead title={t('Usage')} sub={t('Since {date}', { date: new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(data.since)) })} />
      {data.runs.length === 0 && data.models.length === 0 && (
        <Empty title={t('No usage yet')}>
          <p>{t('Runs, tokens and model cost appear here after the first run.')}</p>
        </Empty>
      )}
      {data.runs.length > 0 && (
        <section class="ap-section">
          <h2>{t('Runs')}</h2>
          <dl class="ap-facts">
            {data.runs.map((item) => (
              <div key={item.status}>
                <dt>
                  <Status value={item.status} t={t} />
                </dt>
                <dd>{number.format(item.count)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {data.models.length > 0 && (
        <section class="ap-section">
          <h2>{t('Models')}</h2>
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
                    <td class="num">{number.format(item.calls)}</td>
                    <td class="num">{number.format(item.promptTokens)}</td>
                    <td class="num">{number.format(item.completionTokens)}</td>
                    <td class="num">{formatCost(item.cost)}</td>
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
