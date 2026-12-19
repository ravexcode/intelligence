import { useState } from 'preact/hooks';
import type { LangProps } from '../../../i18n/app';
import { api } from '../../../lib/api';
import { WorkflowEditor } from './workflow-editor';
import { Empty, ErrorNote, Loading, PageHead, WithWorkspace, formatDate, useAction, useLoad, type Ready } from './ui';

function WorkflowList({ i18n, workspace }: Ready) {
  const { t, l, lang } = i18n;
  const [name, setName] = useState('');
  const { data, error, reload } = useLoad(() => api.workflows(workspace.id), [workspace.id]);
  const create = useAction(i18n);
  return (
    <>
      <PageHead title={t('Workflows')} sub={t('Build the steps, publish a version, then run it.')} />
      {workspace.role !== 'VIEWER' && (
        <form
          class="ap-inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim()) return;
            void create.run(async () => {
              const { id } = await api.createWorkflow(workspace.id, name.trim());
              window.location.assign(l(`/dashboard/workflows?id=${id}`));
            });
          }}
        >
          <div class="field">
            <label class="label" for="wf-name">
              {t('New workflow name')}
            </label>
            <input id="wf-name" class="input" required maxLength={120} value={name} onInput={(event) => setName(event.currentTarget.value)} />
          </div>
          <button class="btn btn-accent" disabled={create.busy}>
            {t('Create workflow')}
          </button>
          {create.error && <ErrorNote i18n={i18n} error={create.error} />}
        </form>
      )}
      {error !== undefined && <ErrorNote i18n={i18n} error={error} retry={() => void reload()} />}
      {!data && error === undefined && <Loading t={t} />}
      {data?.data.length === 0 && (
        <Empty title={t('No workflows yet')}>
          <p>{t('Name the first one above. It opens with three steps ready to edit.')}</p>
        </Empty>
      )}
      {data && data.data.length > 0 && (
        <div class="ap-table-wrap">
          <table class="ap-table">
            <thead>
              <tr>
                <th scope="col">{t('Name')}</th>
                <th scope="col">{t('Version')}</th>
                <th scope="col">{t('Updated')}</th>
              </tr>
            </thead>
            <tbody>
              {data.data.map((item) => (
                <tr key={item.id}>
                  <th scope="row">
                    <a href={l(`/dashboard/workflows?id=${item.id}`)}>{item.name}</a>
                  </th>
                  <td>{item.latestVersion === null ? t('Draft') : `v${item.latestVersion}`}</td>
                  <td>{formatDate(item.updatedAt, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function WorkflowsView({ lang }: LangProps) {
  return (
    <WithWorkspace lang={lang}>
      {(ready) => {
        const id = new URLSearchParams(window.location.search).get('id');
        return id ? <WorkflowEditor {...ready} id={id} /> : <WorkflowList {...ready} />;
      }}
    </WithWorkspace>
  );
}
