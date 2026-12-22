import { useEffect, useRef, useState } from 'preact/hooks';
import { Plus } from 'lucide-preact';
import type { LangProps } from '../../../i18n/app';
import { api } from '../../../lib/api';
import { WorkflowEditor } from './workflow-editor';
import { Empty, ErrorNote, LoadStatus, PageHead, WithWorkspace, formatDate, useAction, useLoad, type Ready } from './ui';

function WorkflowList({ i18n, workspace }: Ready) {
  const { t, l, lang } = i18n;
  const [name, setName] = useState('');
  const [projectId, setProjectId] = useState('');
  const input = useRef<HTMLInputElement>(null);
  // The dashboard's "Create workflow" lands here with #wf-name.
  useEffect(() => {
    if (window.location.hash === '#wf-name') input.current?.focus();
  }, []);
  const { data, error, reload } = useLoad(async () => {
    const [workflows, projects] = await Promise.all([api.workflows(workspace.id), api.projects(workspace.id)]);
    return { workflows: workflows.data, projects: projects.data };
  }, [workspace.id]);
  const create = useAction(i18n);
  const projects = data?.projects ?? [];
  const canEdit = workspace.role !== 'VIEWER';
  return (
    <>
      <PageHead title={t('Workflows')} sub={t('Build the steps, publish a version, then run it.')}>
        {canEdit && (
          <a href={l('/get-started')} class="btn btn-soft">
            <Plus size={15} /> {t('New project')}
          </a>
        )}
      </PageHead>
      {canEdit && (
        <form
          class={`ap-inline-form${projects.length > 1 ? ' with-project' : ''}`}
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim()) return;
            void create.run(async () => {
              const { id } = await api.createWorkflow(workspace.id, name.trim(), projectId || projects[0]?.id);
              window.location.assign(l(`/dashboard/workflows?id=${id}`));
            });
          }}
        >
          <div class="field">
            <label class="label" for="wf-name">
              {t('New workflow name')}
            </label>
            <input ref={input} id="wf-name" class="input" required maxLength={100} value={name} onInput={(event) => setName(event.currentTarget.value)} />
          </div>
          {projects.length > 1 && (
            <div class="field">
              <label class="label" for="wf-project">
                {t('Project')}
              </label>
              <select
                id="wf-project"
                class="select"
                value={projectId || projects[0]?.id}
                onChange={(event) => setProjectId(event.currentTarget.value)}
              >
                {projects.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button class="btn btn-accent" disabled={create.busy}>
            {t('Create workflow')}
          </button>
          {create.error && <ErrorNote i18n={i18n} error={create.error} />}
        </form>
      )}
      <LoadStatus i18n={i18n} state={{ data, error, reload }} />
      {data?.workflows.length === 0 && (
        <Empty title={t('No workflows yet')}>
          <p>{t('Name the first one above. It opens with three steps ready to edit.')}</p>
        </Empty>
      )}
      {projects.map((project) => {
        const workflows = data?.workflows.filter((item) => item.projectId === project.id) ?? [];
        if (workflows.length === 0) return null;
        return (
          <section class="ap-group" key={project.id}>
            <h2 class="ap-kicker">{project.name}</h2>
            <ul class="ap-cards">
              {workflows.map((item) => (
                <li key={item.id} class="ap-card-link">
                  <h3>
                    <a href={l(`/dashboard/workflows?id=${item.id}`)}>{item.name}</a>
                  </h3>
                  {item.description && <p>{item.description}</p>}
                  <div class="ap-pills">
                    <span class={`ap-pill${item.latestVersion === null ? '' : ' accent'}`}>
                      {item.latestVersion === null ? t('Draft') : t('Version {version}', { version: item.latestVersion })}
                    </span>
                    <span class="ap-hint">{t('Updated {date}', { date: formatDate(item.updatedAt, lang) })}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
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
