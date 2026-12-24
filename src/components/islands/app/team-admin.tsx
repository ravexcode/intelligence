import { useState } from 'preact/hooks';
import { Download, Send, Trash2 } from 'lucide-preact';
import type { AppI18n } from '../../../i18n/app';
import {
  NOTIFICATION_EVENTS,
  api,
  mcpUrlAllowed,
  type ChannelProvider,
  type ConnectionTest,
  type Integration,
  type McpServer,
  type McpTool,
  type NotificationEvent,
  type Project,
  type Workspace,
} from '../../../lib/api';
import { refreshSession } from '../../../lib/session';
import { openArtifact } from './library';
import { ErrorNote, Field, LoadState, formatDate, useAction, useLoad } from './ui';

/**
 * Team settings for the F8 backend: Slack/Discord channels (Z2), MCP servers
 * (Z4), projects (C74a), export and deletion of the workspace (C74a) and the
 * database connection test (C63a). Webhook URLs and MCP headers are write
 * only: the server never sends them back.
 */

export const EVENT_TEXT: Record<NotificationEvent, string> = {
  'run.failed': 'A run fails',
  'approval.requested': 'A run asks for approval',
  'budget.threshold': 'Spending reaches an alert threshold',
};

/** `reason` of a failed connection test (backend/src/erd/presets.ts). */
export const CONNECTION_REASON: Record<string, string> = {
  AUTH_FAILED: 'Wrong user or password.',
  DATABASE_NOT_FOUND: 'That database doesn’t exist.',
  CONNECTION_REFUSED: 'The server refused the connection. Check the host and port.',
  TIMEOUT: 'No answer. Check the firewall or the provider’s allowed IPs.',
  TLS_ERROR: 'The TLS certificate can’t be verified. Use the host name on the provider’s certificate; for a private CA, ask the operator to add it.',
  SSL_MODE_REJECTED: 'Use sslmode=verify-full (or leave sslmode out): the certificate and host name must be verified.',
  SSL_REQUIRED: 'The server requires SSL.',
  TOO_MANY_CONNECTIONS: 'Connection limit reached. Use the pooler for reads.',
  UNKNOWN: 'Couldn’t connect to the database.',
};

const HEADER_NAME = /^[A-Za-z0-9-]{1,100}$/;

/** "Authorization: Bearer x" per line -> headers; null when a line is not `Name: value`. */
export function parseHeaders(text: string): Record<string, string> | null {
  const headers: Record<string, string> = {};
  for (const line of text.split('\n').map((item) => item.trim()).filter(Boolean)) {
    const colon = line.indexOf(':');
    if (colon < 1) return null;
    const name = line.slice(0, colon).trim();
    const value = line.slice(colon + 1).trim();
    if (!HEADER_NAME.test(name) || !value) return null;
    headers[name] = value;
  }
  return headers;
}

/** Slack and Discord incoming webhook URLs, as the server checks them. */
export function webhookProvider(url: string): ChannelProvider | null {
  if (/^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/_-]+$/.test(url)) return 'slack';
  if (/^https:\/\/(?:discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+$/.test(url)) return 'discord';
  return null;
}

function ConfirmDelete({ i18n, label, question, onConfirm }: { i18n: AppI18n; label: string; question: string; onConfirm: () => Promise<unknown> }) {
  const { t } = i18n;
  const [asking, setAsking] = useState(false);
  const act = useAction(i18n);
  return (
    <span class="ap-actions">
      {asking ? (
        <>
          <span>{question}</span>
          <button type="button" class="btn btn-accent btn-sm" disabled={act.busy} onClick={() => void act.run(onConfirm)}>
            {t('Delete')}
          </button>
          <button type="button" class="btn btn-quiet btn-sm" onClick={() => setAsking(false)}>
            {t('Cancel')}
          </button>
        </>
      ) : (
        <button type="button" class="ap-icon-btn" aria-label={label} onClick={() => setAsking(true)}>
          <Trash2 size={16} />
        </button>
      )}
      {act.error && <ErrorNote i18n={i18n} error={act.error} />}
    </span>
  );
}

// Notification channels ------------------------------------------------------

function ChannelTest({ i18n, workspaceId, channelId }: { i18n: AppI18n; workspaceId: string; channelId: string }) {
  const { t } = i18n;
  const act = useAction(i18n);
  const [result, setResult] = useState<{ ok: boolean; error?: string } | null>(null);
  return (
    <>
      <button type="button" class="btn btn-ghost btn-sm" disabled={act.busy} onClick={() => void act.run(async () => setResult(await api.testChannel(workspaceId, channelId)))}>
        <Send size={14} aria-hidden="true" /> {t('Send a test')}
      </button>
      <span role="status" class="ap-hint">
        {result && (result.ok ? t('Test message sent.') : t('The test message didn’t arrive. Check the webhook URL in Slack or Discord.'))}
      </span>
      {act.error && <ErrorNote i18n={i18n} error={act.error} />}
    </>
  );
}

function AddChannel({ i18n, workspaceId, onAdded }: { i18n: AppI18n; workspaceId: string; onAdded: () => Promise<void> }) {
  const { t } = i18n;
  const save = useAction(i18n);
  const [invalid, setInvalid] = useState<'' | 'url' | 'events'>('');
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const values = new FormData(form);
    const url = String(values.get('webhookUrl') ?? '').trim();
    const events = values.getAll('events').map(String) as NotificationEvent[];
    const provider = webhookProvider(url);
    if (!provider) return setInvalid('url');
    if (events.length === 0) return setInvalid('events');
    setInvalid('');
    const ok = await save.run(async () => {
      await api.addChannel(workspaceId, { name: String(values.get('name')).trim(), provider, webhookUrl: url, events });
      await onAdded();
    });
    if (ok) form.reset();
  };
  return (
    <form class="ap-form" onSubmit={(event) => void submit(event)}>
      <Field t={t} id="ch-name" label={t('Name')}>
        <input id="ch-name" name="name" class="input" required maxLength={100} placeholder="#alerts" />
      </Field>
      <Field t={t} id="ch-url" label={t('Incoming webhook URL')} hint={t('Slack (hooks.slack.com) or Discord (discord.com/api/webhooks). It is stored encrypted and never shown again.')} invalid={invalid === 'url'}>
        <input id="ch-url" name="webhookUrl" class="input" type="password" autocomplete="off" required aria-invalid={invalid === 'url'} aria-describedby={invalid === 'url' ? 'ch-url-error' : 'ch-url-hint'} />
      </Field>
      <fieldset class="ap-choices ap-wide">
        <legend class="label">{t('Send when')}</legend>
        {NOTIFICATION_EVENTS.map((value) => (
          <label key={value} class="ap-check">
            <input type="checkbox" name="events" value={value} defaultChecked={value === 'run.failed'} />
            <span>{t(EVENT_TEXT[value])}</span>
          </label>
        ))}
        {invalid === 'events' && <p class="ap-field-error">{t('Choose at least one event.')}</p>}
      </fieldset>
      {save.error && <ErrorNote i18n={i18n} error={save.error} />}
      <button class="btn btn-accent" disabled={save.busy}>
        {t('Add channel')}
      </button>
    </form>
  );
}

export function ChannelsSection({ i18n, workspaceId }: { i18n: AppI18n; workspaceId: string }) {
  const { t } = i18n;
  const state = useLoad(() => api.channels(workspaceId).then(({ data }) => data), [workspaceId]);
  return (
    <>
      <LoadState i18n={i18n} state={state}>
        {(channels) =>
          channels.length === 0 ? (
            <p class="ap-none">{t('No channels. Alerts go by email only.')}</p>
          ) : (
            <ul class="ap-secrets">
              {channels.map((channel) => (
                <li key={channel.id}>
                  <span>
                    <strong>{channel.name}</strong>
                    <span class="ap-pill">{channel.provider === 'slack' ? 'Slack' : 'Discord'}</span>
                    <code>{channel.hint}</code>
                    <small>{channel.events.map((item) => t(EVENT_TEXT[item] ?? item)).join(' · ')}</small>
                  </span>
                  <span class="ap-actions">
                    <ChannelTest i18n={i18n} workspaceId={workspaceId} channelId={channel.id} />
                    <ConfirmDelete
                      i18n={i18n}
                      label={t('Delete {name}', { name: channel.name })}
                      question={t('Delete {name}?', { name: channel.name })}
                      onConfirm={() => api.deleteChannel(workspaceId, channel.id).then(state.reload)}
                    />
                  </span>
                </li>
              ))}
            </ul>
          )
        }
      </LoadState>
      <details class="ag-add">
        <summary>{t('Add a Slack or Discord channel')}</summary>
        <AddChannel i18n={i18n} workspaceId={workspaceId} onAdded={state.reload} />
      </details>
    </>
  );
}

// MCP servers ----------------------------------------------------------------

function McpTools({ i18n, workspaceId, server, onSaved }: { i18n: AppI18n; workspaceId: string; server: McpServer; onSaved: () => Promise<void> }) {
  const { t } = i18n;
  const [tools, setTools] = useState<McpTool[] | null>(null);
  const [allowed, setAllowed] = useState<Set<string>>(new Set(server.allowedTools));
  const discover = useAction(i18n);
  const save = useAction(i18n);
  const [done, setDone] = useState('');
  return (
    <div class="mcp-tools">
      <button
        type="button"
        class="btn btn-ghost btn-sm"
        disabled={discover.busy}
        onClick={() =>
          void discover.run(async () => {
            const { data } = await api.discoverMcpTools(workspaceId, server.id);
            setTools(data);
            setAllowed(new Set(data.filter((tool) => tool.allowed).map((tool) => tool.name)));
          })
        }
      >
        {discover.busy ? t('Asking the server…') : t('Discover tools')}
      </button>
      {discover.error && <ErrorNote i18n={i18n} error={discover.error} />}
      {tools && (
        <form
          class="ap-form single"
          onSubmit={(event) => {
            event.preventDefault();
            setDone('');
            void save.run(async () => {
              await api.updateMcpServer(workspaceId, server.id, { allowedTools: [...allowed] });
              await onSaved();
              setDone(t('Allowed tools saved.'));
            });
          }}
        >
          {tools.length === 0 ? (
            <p class="ap-none">{t('The server lists no tools.')}</p>
          ) : (
            <fieldset class="ap-choices">
              <legend class="label">{t('Tools agents may call')}</legend>
              {tools.map((tool) => (
                <label key={tool.name} class="ap-check">
                  <input
                    type="checkbox"
                    checked={allowed.has(tool.name)}
                    onChange={(event) => {
                      const next = new Set(allowed);
                      if (event.currentTarget.checked) next.add(tool.name);
                      else next.delete(tool.name);
                      setAllowed(next);
                    }}
                  />
                  <span>
                    <code>{tool.name}</code> {tool.description && <small class="ap-hint">{tool.description}</small>}
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {save.error && <ErrorNote i18n={i18n} error={save.error} />}
          <div class="ap-save">
            <button class="btn btn-accent btn-sm" disabled={save.busy}>
              {t('Save allowed tools')}
            </button>
            <span role="status">{done}</span>
          </div>
        </form>
      )}
    </div>
  );
}

function AddMcpServer({ i18n, workspaceId, onAdded }: { i18n: AppI18n; workspaceId: string; onAdded: () => Promise<void> }) {
  const { t } = i18n;
  const save = useAction(i18n);
  const [invalid, setInvalid] = useState<'' | 'url' | 'headers'>('');
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const values = new FormData(form);
    const url = String(values.get('url') ?? '').trim();
    const headers = parseHeaders(String(values.get('headers') ?? ''));
    if (!mcpUrlAllowed(url)) return setInvalid('url');
    if (headers === null) return setInvalid('headers');
    setInvalid('');
    const ok = await save.run(async () => {
      await api.addMcpServer(workspaceId, { name: String(values.get('name')).trim(), url, ...(Object.keys(headers).length > 0 ? { headers } : {}) });
      await onAdded();
    });
    if (ok) form.reset();
  };
  return (
    <form class="ap-form" onSubmit={(event) => void submit(event)}>
      <Field t={t} id="mcp-name" label={t('Name')}>
        <input id="mcp-name" name="name" class="input" required maxLength={100} />
      </Field>
      <Field t={t} id="mcp-url" label={t('Server URL')} hint={t('HTTPS only, with no password, token or key in it: put those in the headers. Private and local addresses are refused.')} invalid={invalid === 'url'}>
        <input id="mcp-url" name="url" class="input" type="url" required maxLength={2000} placeholder="https://" aria-invalid={invalid === 'url'} aria-describedby={invalid === 'url' ? 'mcp-url-error' : 'mcp-url-hint'} />
      </Field>
      <div class="ap-wide">
        <Field t={t} id="mcp-headers" label={t('Headers (optional)')} hint={t('One per line, as Name: value. Stored encrypted and never shown again.')} invalid={invalid === 'headers'}>
          <textarea id="mcp-headers" name="headers" class="textarea mono" rows={3} spellcheck={false} autocomplete="off" placeholder="Authorization: Bearer …" aria-invalid={invalid === 'headers'} aria-describedby={invalid === 'headers' ? 'mcp-headers-error' : 'mcp-headers-hint'} />
        </Field>
      </div>
      {save.error && <ErrorNote i18n={i18n} error={save.error} />}
      <div class="ap-save ap-wide">
        <button class="btn btn-accent" disabled={save.busy}>
          {t('Add server')}
        </button>
        <span class="ap-hint">{t('No tool is allowed until you choose them.')}</span>
      </div>
    </form>
  );
}

export function McpSection({ i18n, workspaceId, manage }: { i18n: AppI18n; workspaceId: string; manage: boolean }) {
  const { t } = i18n;
  const state = useLoad(() => api.mcpServers(workspaceId).then(({ data }) => data), [workspaceId]);
  const toggle = useAction(i18n);
  return (
    <>
      <LoadState i18n={i18n} state={state}>
        {(servers) =>
          servers.length === 0 ? (
            <p class="ap-none">{t('No MCP servers. Agents use only the built-in tools.')}</p>
          ) : (
            <ul class="ap-secrets">
              {servers.map((server) => (
                <li key={server.id} class="mcp-server">
                  <span>
                    <strong>{server.name}</strong>
                    <code>{server.origin}</code>
                    <span class="ap-pill">{server.enabled ? t('On') : t('Off')}</span>
                    {server.urlRejected && <span class="ap-pill">{t('Not used: its URL carries credentials. Delete it and add it again with headers.')}</span>}
                    <small>{t('{count} tools allowed', { count: server.allowedTools.length })}</small>
                    {server.hasHeaders && <small>{t('With headers')}</small>}
                  </span>
                  {manage && (
                    <span class="ap-actions">
                      <button
                        type="button"
                        class="btn btn-ghost btn-sm"
                        disabled={toggle.busy}
                        onClick={() =>
                          void toggle.run(async () => {
                            await api.updateMcpServer(workspaceId, server.id, { enabled: !server.enabled });
                            await state.reload();
                          })
                        }
                      >
                        {server.enabled ? t('Turn off') : t('Turn on')}
                      </button>
                      <ConfirmDelete
                        i18n={i18n}
                        label={t('Delete {name}', { name: server.name })}
                        question={t('Delete {name}? Agents lose its tools.', { name: server.name })}
                        onConfirm={() => api.deleteMcpServer(workspaceId, server.id).then(state.reload)}
                      />
                    </span>
                  )}
                  {manage && <McpTools i18n={i18n} workspaceId={workspaceId} server={server} onSaved={state.reload} />}
                </li>
              ))}
            </ul>
          )
        }
      </LoadState>
      {toggle.error && <ErrorNote i18n={i18n} error={toggle.error} />}
      {manage ? (
        <details class="ag-add">
          <summary>{t('Add an MCP server')}</summary>
          <AddMcpServer i18n={i18n} workspaceId={workspaceId} onAdded={state.reload} />
        </details>
      ) : (
        <p class="ap-hint">{t('Owners and admins add MCP servers and choose their tools.')}</p>
      )}
    </>
  );
}

// Projects -------------------------------------------------------------------

function ProjectRow({ i18n, project, canEdit, canDelete, onChanged }: { i18n: AppI18n; project: Project; canEdit: boolean; canDelete: boolean; onChanged: () => Promise<void> }) {
  const { t } = i18n;
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirm, setConfirm] = useState('');
  const save = useAction(i18n);
  const remove = useAction(i18n);
  return (
    <li>
      {editing ? (
        <form
          class="ap-form pj-edit"
          onSubmit={(event) => {
            event.preventDefault();
            const values = new FormData(event.currentTarget as HTMLFormElement);
            const name = String(values.get('name') ?? '').trim();
            const description = String(values.get('description') ?? '').trim();
            if (!name) return;
            void save.run(async () => {
              await api.updateProject(project.id, { name, description: description || null });
              setEditing(false);
              await onChanged();
            });
          }}
        >
          <Field t={t} id={`pj-name-${project.id}`} label={t('Name')}>
            <input id={`pj-name-${project.id}`} name="name" class="input" required maxLength={100} defaultValue={project.name} />
          </Field>
          <Field t={t} id={`pj-desc-${project.id}`} label={t('Description (optional)')}>
            <input id={`pj-desc-${project.id}`} name="description" class="input" maxLength={1000} defaultValue={project.description ?? ''} />
          </Field>
          {save.error && <ErrorNote i18n={i18n} error={save.error} />}
          <div class="ap-save ap-wide">
            <button class="btn btn-accent btn-sm" disabled={save.busy}>
              {t('Save changes')}
            </button>
            <button type="button" class="btn btn-quiet btn-sm" onClick={() => setEditing(false)}>
              {t('Cancel')}
            </button>
          </div>
        </form>
      ) : (
        <>
          <span>
            <strong>{project.name}</strong>
            {project.description && <small>{project.description}</small>}
          </span>
          <span class="ap-actions">
            {canEdit && (
              <button type="button" class="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>
                {t('Edit')}
              </button>
            )}
            {canDelete && !deleting && (
              <button type="button" class="ap-icon-btn" aria-label={t('Delete {name}', { name: project.name })} onClick={() => setDeleting(true)}>
                <Trash2 size={16} />
              </button>
            )}
          </span>
        </>
      )}
      {deleting && (
        <form
          class="ap-inline-form pj-delete"
          onSubmit={(event) => {
            event.preventDefault();
            if (confirm !== project.name) return;
            void remove.run(async () => {
              await api.deleteProject(project.id, confirm);
              await onChanged();
            });
          }}
        >
          <Field t={t} id={`pj-confirm-${project.id}`} label={t('Type {name} to delete the project and its workflows, agents and schemas', { name: project.name })}>
            <input id={`pj-confirm-${project.id}`} class="input" autocomplete="off" value={confirm} onInput={(event) => setConfirm(event.currentTarget.value)} />
          </Field>
          <span class="ap-actions">
            <button class="btn btn-accent btn-sm" disabled={remove.busy || confirm !== project.name}>
              {t('Delete project')}
            </button>
            <button
              type="button"
              class="btn btn-quiet btn-sm"
              onClick={() => {
                setDeleting(false);
                setConfirm('');
              }}
            >
              {t('Cancel')}
            </button>
          </span>
          {remove.error && <ErrorNote i18n={i18n} error={remove.error} />}
        </form>
      )}
    </li>
  );
}

export function ProjectsSection({ i18n, workspace }: { i18n: AppI18n; workspace: Workspace }) {
  const { t } = i18n;
  const canEdit = workspace.role !== 'VIEWER';
  const canDelete = workspace.role === 'OWNER' || workspace.role === 'ADMIN';
  const state = useLoad(() => api.projects(workspace.id).then(({ data }) => data), [workspace.id]);
  return (
    <LoadState i18n={i18n} state={state}>
      {(projects) =>
        projects.length === 0 ? (
          <p class="ap-none">{t('No projects yet.')}</p>
        ) : (
          <ul class="ap-secrets pj-list">
            {projects.map((project) => (
              <ProjectRow key={project.id} i18n={i18n} project={project} canEdit={canEdit} canDelete={canDelete} onChanged={state.reload} />
            ))}
          </ul>
        )
      }
    </LoadState>
  );
}

// Export and deletion ----------------------------------------------------------

export function DataSection({ i18n, workspace }: { i18n: AppI18n; workspace: Workspace }) {
  const { t, l, lang } = i18n;
  const isOwner = workspace.role === 'OWNER';
  const exporting = useAction(i18n);
  const [exported, setExported] = useState<{ id: string; name: string } | null>(null);
  const [confirm, setConfirm] = useState('');
  const [scheduled, setScheduled] = useState<string | null>(workspace.deletionScheduledAt ?? null);
  const remove = useAction(i18n);
  const cancel = useAction(i18n);
  const download = useAction(i18n);
  return (
    <>
      <div class="ap-actions">
        <button
          type="button"
          class="btn btn-ghost"
          disabled={exporting.busy}
          onClick={() =>
            void exporting.run(async () => {
              const artifact = await api.exportWorkspace(workspace.id);
              setExported({ id: artifact.id, name: artifact.name });
            })
          }
        >
          <Download size={15} /> {exporting.busy ? t('Exporting…') : t('Export workspace data')}
        </button>
        {exported && (
          <button type="button" class="btn btn-ghost" disabled={download.busy} onClick={() => void download.run(() => openArtifact(exported.id))}>
            {t('Download {name}', { name: exported.name })}
          </button>
        )}
      </div>
      <p class="ap-hint">
        {t('A JSON file with projects, workflows, agents, boards and schemas, without secrets. It also appears in')}{' '}
        <a class="ap-link" href={l('/dashboard/artifacts')}>
          {t('Files')}
        </a>
        .
      </p>
      {exporting.error && <ErrorNote i18n={i18n} error={exporting.error} />}
      {download.error && <ErrorNote i18n={i18n} error={download.error} />}

      {isOwner && (
        <div class="ws-danger">
          <h3 class="ap-kicker">{t('Delete workspace')}</h3>
          {scheduled ? (
            <>
              <p class="ap-note" role="status">
                {t('This workspace will be deleted on {date}. Until then you can cancel.', { date: formatDate(scheduled, lang) })}
              </p>
              <button
                type="button"
                class="btn btn-accent"
                disabled={cancel.busy}
                onClick={() =>
                  void cancel.run(async () => {
                    await api.cancelWorkspaceDeletion(workspace.id);
                    setScheduled(null);
                    refreshSession();
                  })
                }
              >
                {t('Cancel deletion')}
              </button>
              {cancel.error && <ErrorNote i18n={i18n} error={cancel.error} />}
            </>
          ) : (
            <form
              class="ap-inline-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (confirm !== workspace.slug) return;
                void remove.run(async () => {
                  const result = await api.deleteWorkspace(workspace.id, confirm);
                  setScheduled(result.deletionScheduledAt);
                  setConfirm('');
                  refreshSession();
                });
              }}
            >
              <Field t={t} id="ws-delete" label={t('Type {slug} to schedule the deletion of everything in this workspace', { slug: workspace.slug })}>
                <input id="ws-delete" class="input" autocomplete="off" value={confirm} onInput={(event) => setConfirm(event.currentTarget.value)} />
              </Field>
              <button class="btn btn-accent" disabled={remove.busy || confirm !== workspace.slug}>
                {t('Schedule deletion')}
              </button>
              {remove.error && <ErrorNote i18n={i18n} error={remove.error} />}
            </form>
          )}
          <p class="ap-hint">{t('Deletion waits a grace period. Export first if you need the data.')}</p>
        </div>
      )}
    </>
  );
}

// Connection test --------------------------------------------------------------

export function ConnectionTestForm({ i18n, workspaceId, databases }: { i18n: AppI18n; workspaceId: string; databases: Integration[] }) {
  const { t } = i18n;
  const [id, setId] = useState(databases[0]?.id ?? '');
  const [result, setResult] = useState<ConnectionTest | null>(null);
  const act = useAction(i18n);
  const target = databases.find((item) => item.id === id) ?? databases[0];
  return (
    <form
      class="ap-inline-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!target) return;
        setResult(null);
        void act.run(async () => setResult(await api.testIntegration(workspaceId, target.id)));
      }}
    >
      <Field t={t} id="wt-db" label={t('Database')}>
        <select id="wt-db" class="select" value={target?.id} onChange={(event) => setId(event.currentTarget.value)}>
          {databases.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </Field>
      <button class="btn btn-ghost" disabled={act.busy}>
        {act.busy ? t('Testing…') : t('Test connection')}
      </button>
      <div role="status" class="ws-test">
        {result &&
          (result.ok ? (
            <p>{result.serverVersion ? t('Connected. Server {version}.', { version: result.serverVersion }) : t('Connected.')}</p>
          ) : (
            <p class="ap-field-error">{t(CONNECTION_REASON[result.reason ?? 'UNKNOWN'] ?? CONNECTION_REASON.UNKNOWN!)}</p>
          ))}
        {result?.pooled && <p class="ap-hint">{t('This is a pooled connection: fine for reading, but use the direct connection for migrations.')}</p>}
      </div>
      {act.error && <ErrorNote i18n={i18n} error={act.error} />}
    </form>
  );
}
