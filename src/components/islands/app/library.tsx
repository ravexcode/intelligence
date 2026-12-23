import { useState } from 'preact/hooks';
import { Bot, Download, Network, Trash2 } from 'lucide-preact';
import type { AppI18n, LangProps } from '../../../i18n/app';
import { api, type Artifact, type Project, type TemplateSummary } from '../../../lib/api';
import { Empty, ErrorNote, Field, LoadState, PageHead, WithWorkspace, formatDate, useAction, useLoad, type Ready } from './ui';

/**
 * Templates (Z3) and files (C53). A template becomes an unpublished workflow
 * draft or an agent at version 1; files are artifacts the system stores
 * (workspace exports, agent output) behind short-lived signed URLs.
 */

/** Downloads an artifact through a signed URL to the private bucket. */
export async function openArtifact(id: string) {
  const { url } = await api.artifactDownloadUrl(id);
  // Only follow web links; anything else (javascript:, data:) is refused.
  if (!/^https?:\/\//i.test(url)) throw new Error('Unexpected download URL');
  window.location.assign(url);
}

/** "1.2 MB" with the page locale. */
export function formatSize(bytes: number, lang: string): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${new Intl.NumberFormat(lang, { maximumFractionDigits: unit === 0 ? 0 : 1 }).format(value)} ${units[unit]}`;
}

function UseTemplate({ i18n, workspaceId, template, projects }: { i18n: AppI18n; workspaceId: string; template: TemplateSummary; projects: Project[] }) {
  const { t, l } = i18n;
  const save = useAction(i18n);
  const id = (name: string) => `tp-${template.id}-${name}`;
  return (
    <form
      class="ap-form"
      onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget as HTMLFormElement);
        const name = String(values.get('name') ?? '').trim();
        const projectId = String(values.get('project') ?? '');
        void save.run(async () => {
          const created = await api.instantiateTemplate(workspaceId, template.id, { ...(name ? { name } : {}), ...(projectId ? { projectId } : {}) });
          window.location.assign(l(created.kind === 'workflow' ? `/dashboard/workflows?id=${created.workflow.id}` : `/dashboard/agents?id=${created.agent.id}`));
        });
      }}
    >
      <Field t={t} id={id('name')} label={t('Name (optional)')}>
        <input id={id('name')} name="name" class="input" maxLength={100} placeholder={template.name} disabled={save.busy} />
      </Field>
      {projects.length > 0 && (
        <Field t={t} id={id('project')} label={template.kind === 'workflow' ? t('Project') : t('Project (optional)')}>
          <select id={id('project')} name="project" class="select" disabled={save.busy}>
            {template.kind === 'agent' && <option value="">{t('No project')}</option>}
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      {save.error && <ErrorNote i18n={i18n} error={save.error} />}
      <div class="ap-save ap-wide">
        <button class="btn btn-accent btn-sm" disabled={save.busy}>
          {template.kind === 'workflow' ? t('Create workflow draft') : t('Create agent')}
        </button>
        <span class="ap-hint">{template.kind === 'workflow' ? t('Review it and publish it yourself; triggers start only after publishing.') : t('Starts at version 1. Test it before using it in a workflow.')}</span>
      </div>
    </form>
  );
}

function Templates({ i18n, workspace }: Ready) {
  const { t } = i18n;
  const canEdit = workspace.role !== 'VIEWER';
  const state = useLoad(async () => {
    const [templates, projects] = await Promise.all([api.templates(), api.projects(workspace.id).then(({ data }) => data, () => [] as Project[])]);
    return { templates: templates.data, projects };
  }, [workspace.id]);
  const [open, setOpen] = useState('');
  return (
    <>
      <PageHead title={t('Templates')} sub={t('Start from a ready workflow or agent and adapt it.')} />
      <LoadState i18n={i18n} state={state}>
        {({ templates, projects }) =>
          templates.length === 0 ? (
            <Empty title={t('No templates')} />
          ) : (
            <ul class="tp-list">
              {templates.map((template) => (
                <li key={template.id} class="tp-item">
                  <div class="tp-head">
                    <span class="ap-pill">
                      {template.kind === 'workflow' ? <Network size={12} aria-hidden="true" /> : <Bot size={12} aria-hidden="true" />} {template.kind === 'workflow' ? t('Workflow') : t('Agent')}
                    </span>
                    <h2>{template.name}</h2>
                  </div>
                  <p>{template.description}</p>
                  {canEdit &&
                    (open === template.id ? (
                      <UseTemplate i18n={i18n} workspaceId={workspace.id} template={template} projects={projects} />
                    ) : (
                      <button type="button" class="btn btn-ghost btn-sm" onClick={() => setOpen(template.id)}>
                        {t('Use template')}
                      </button>
                    ))}
                </li>
              ))}
            </ul>
          )
        }
      </LoadState>
    </>
  );
}

function ArtifactRow({ i18n, artifact, canDelete, onDeleted }: { i18n: AppI18n; artifact: Artifact; canDelete: boolean; onDeleted: () => Promise<void> }) {
  const { t, lang } = i18n;
  const download = useAction(i18n);
  const remove = useAction(i18n);
  const [asking, setAsking] = useState(false);
  return (
    <tr>
      <th scope="row">
        {artifact.name}
        <small>{artifact.contentType}</small>
      </th>
      <td data-label={t('Kind')}>{artifact.kind}</td>
      <td data-label={t('Size')} class="num">
        {formatSize(artifact.size, lang)}
      </td>
      <td data-label={t('Created')}>{formatDate(artifact.createdAt, lang)}</td>
      <td data-label={t('Expires')}>{artifact.expiresAt ? formatDate(artifact.expiresAt, lang) : t('Never')}</td>
      <td>
        <span class="ap-actions">
          <button type="button" class="btn btn-ghost btn-sm" disabled={download.busy} onClick={() => void download.run(() => openArtifact(artifact.id))} aria-label={t('Download {name}', { name: artifact.name })}>
            <Download size={14} aria-hidden="true" /> {t('Download')}
          </button>
          {canDelete &&
            (asking ? (
              <>
                <button
                  type="button"
                  class="btn btn-accent btn-sm"
                  disabled={remove.busy}
                  onClick={() =>
                    void remove.run(async () => {
                      await api.deleteArtifact(artifact.id);
                      await onDeleted();
                    })
                  }
                >
                  {t('Delete')}
                </button>
                <button type="button" class="btn btn-quiet btn-sm" onClick={() => setAsking(false)}>
                  {t('Cancel')}
                </button>
              </>
            ) : (
              <button type="button" class="ap-icon-btn" aria-label={t('Delete {name}', { name: artifact.name })} onClick={() => setAsking(true)}>
                <Trash2 size={16} />
              </button>
            ))}
        </span>
        {(download.error || remove.error) && <ErrorNote i18n={i18n} error={download.error || remove.error} />}
      </td>
    </tr>
  );
}

function Artifacts({ i18n, workspace }: Ready) {
  const { t } = i18n;
  const canDelete = workspace.role === 'OWNER' || workspace.role === 'ADMIN';
  const state = useLoad(() => api.artifacts(workspace.id).then(({ data }) => data), [workspace.id]);
  return (
    <>
      <PageHead title={t('Files')} sub={t('Exports and files produced by agents. Downloads use a link that expires in minutes.')} />
      <LoadState i18n={i18n} state={state}>
        {(artifacts) =>
          artifacts.length === 0 ? (
            <Empty title={t('No files yet')}>
              <p>{t('Workspace exports and agent output appear here.')}</p>
            </Empty>
          ) : (
            <div class="ap-table-wrap">
              <table class="ap-table">
                <caption class="sr-only">{t('Files')}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t('Name')}</th>
                    <th scope="col">{t('Kind')}</th>
                    <th scope="col" class="num">
                      {t('Size')}
                    </th>
                    <th scope="col">{t('Created')}</th>
                    <th scope="col">{t('Expires')}</th>
                    <th scope="col">
                      <span class="sr-only">{t('Actions')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {artifacts.map((artifact) => (
                    <ArtifactRow key={artifact.id} i18n={i18n} artifact={artifact} canDelete={canDelete} onDeleted={state.reload} />
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </LoadState>
    </>
  );
}

export function TemplatesView({ lang }: LangProps) {
  return <WithWorkspace lang={lang}>{(ready) => <Templates {...ready} />}</WithWorkspace>;
}

export function ArtifactsView({ lang }: LangProps) {
  return <WithWorkspace lang={lang}>{(ready) => <Artifacts {...ready} />}</WithWorkspace>;
}
