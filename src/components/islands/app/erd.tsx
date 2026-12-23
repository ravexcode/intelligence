import { useEffect, useState } from 'preact/hooks';
import { Download, Upload } from 'lucide-preact';
import type { AppI18n, LangProps } from '../../../i18n/app';
import { api, detailList, type ApiError, type ErdColumn, type ErdDocument, type ErdIssue, type ErdRelation, type ErdSchema, type ErdTable, type Integration } from '../../../lib/api';
import { AssistantSection, IntrospectSection, MigrationsSection, VersionsSection } from './erd-lab';
import { BackLink, Empty, ErrorNote, Field, LoadState, PageHead, WithWorkspace, formatDate, useAction, useLoad, type Ready } from './ui';

/**
 * Database ERD (FEATURES §10, backend/src/routes/erd.ts): schemas per
 * workspace, imported from and exported to `schema.prisma`. Versions, SQL,
 * introspection, migrations and the assistant live in erd-lab.tsx; only an
 * approved migration ever touches a database.
 */

/** Largest `schema.prisma` the server takes (characters). */
export const MAX_PRISMA_SOURCE = 500_000;

/** Problems of a 422 ERD_INVALID: `error.details`, or the JSON message older servers sent. */
export function erdIssuesFromError(error: unknown): ErdIssue[] | null {
  const list = detailList(error, 'ERD_INVALID');
  return list ? list.filter((item): item is ErdIssue => typeof (item as ErdIssue)?.path === 'string' && typeof (item as ErdIssue)?.message === 'string') : null;
}

/** Server detail of a failed import (`Campo inválido "…"`, line number), shown under the translated title. */
export function importDetail(error: unknown): string {
  const { code, message } = (error ?? {}) as ApiError;
  return code === 'PRISMA_PARSE_ERROR' && typeof message === 'string' ? message : '';
}

/** Columns of the primary key: `@@id` when set, else the columns marked `primaryKey`. */
export function primaryKeyOf(table: ErdTable): string[] {
  return table.primaryKey?.length ? table.primaryKey : table.columns.filter((column) => column.primaryKey).map((column) => column.name);
}

/** "String?", "Role[]", "Decimal @db.Decimal(14, 6)": the column type as Prisma writes it. */
export function columnType(column: ErdColumn): string {
  const base = `${column.type}${column.list ? '[]' : column.nullable ? '?' : ''}`;
  return column.dbType ? `${base} @db.${column.dbType}` : base;
}

/** "Card.boardId → Board.id". */
export function relationLabel(relation: ErdRelation): string {
  const side = (table: string, columns: string[]) => `${table}.${columns.length === 1 ? columns[0] : `(${columns.join(', ')})`}`;
  return `${side(relation.fromTable, relation.fromColumns)} → ${side(relation.toTable, relation.toColumns)}`;
}

export function documentStats(document: ErdDocument) {
  return {
    tables: document.tables.length,
    columns: document.tables.reduce((sum, table) => sum + table.columns.length, 0),
    relations: document.relations.length,
    enums: document.enums.length,
  };
}

function download(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A failed save or import: translated title, the server's own detail and each document problem. */
function ErdError({ i18n, error }: { i18n: AppI18n; error: unknown }) {
  const { t } = i18n;
  const issues = erdIssuesFromError(error);
  const detail = importDetail(error);
  if (!issues && !detail) return <ErrorNote i18n={i18n} error={error} />;
  return (
    <div class="ap-error erd-error" role="alert">
      <p>{detail ? t('Schema couldn’t be imported') : t('The schema has problems. Fix them and try again.')}</p>
      {detail && <p class="ap-hint">{detail}</p>}
      {issues && issues.length > 0 && (
        <ul class="erd-issues">
          {issues.map((issue) => (
            <li key={`${issue.path}-${issue.message}`}>
              <code>{issue.path}</code> {issue.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A `schema.prisma` from a file or pasted. The text stays when the server refuses it, so the person can fix it. */
function PrismaSource({ i18n, id, value, onChange, disabled }: { i18n: AppI18n; id: string; value: string; onChange: (value: string) => void; disabled?: boolean }) {
  const { t } = i18n;
  const [fileError, setFileError] = useState('');
  return (
    <>
      <Field t={t} id={`${id}-file`} label={t('schema.prisma file')}>
        <input
          id={`${id}-file`}
          type="file"
          class="input ag-file"
          accept=".prisma,text/plain"
          disabled={disabled}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            setFileError('');
            if (!file) return;
            if (file.size > MAX_PRISMA_SOURCE) return setFileError(t('That file is too large. The limit is 500 KB.'));
            void file.text().then(onChange);
          }}
        />
      </Field>
      {fileError && <ErrorNote i18n={i18n} error={fileError} />}
      <Field t={t} id={`${id}-text`} label={t('Or paste it')}>
        <textarea id={`${id}-text`} class="textarea ag-md" rows={8} spellcheck={false} maxLength={MAX_PRISMA_SOURCE} value={value} disabled={disabled} placeholder={'model User {\n  id    String @id @default(uuid())\n  email String @unique\n}'} onInput={(event) => onChange(event.currentTarget.value)} />
      </Field>
    </>
  );
}

function NewSchema({ i18n, workspaceId }: { i18n: AppI18n; workspaceId: string }) {
  const { t, l } = i18n;
  const [name, setName] = useState('');
  const [source, setSource] = useState('');
  const save = useAction(i18n);
  return (
    <form
      class="ap-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim() || save.busy) return;
        void save.run(async () => {
          const created = await api.createErdSchema(workspaceId, { name: name.trim(), ...(source.trim() ? { prismaSchema: source } : {}) });
          window.location.assign(l(`/dashboard/erd?id=${created.id}`));
        });
      }}
    >
      <Field t={t} id="erd-name" label={t('Schema name')}>
        <input id="erd-name" class="input" required maxLength={100} value={name} disabled={save.busy} onInput={(event) => setName(event.currentTarget.value)} />
      </Field>
      <div class="ap-wide">
        <PrismaSource i18n={i18n} id="erd-new" value={source} onChange={setSource} disabled={save.busy} />
      </div>
      {save.reason !== undefined && (
        <div class="ap-wide">
          <ErdError i18n={i18n} error={save.reason} />
        </div>
      )}
      <div class="ap-save ap-wide">
        <button class="btn btn-accent" disabled={save.busy}>
          <Upload size={15} /> {save.busy ? t('Importing…') : source.trim() ? t('Import Prisma schema') : t('Create empty schema')}
        </button>
      </div>
    </form>
  );
}

function SchemaList({ i18n, workspace }: Ready) {
  const { t, l, lang } = i18n;
  const canEdit = workspace.role !== 'VIEWER';
  const state = useLoad(() => api.erdSchemas(workspace.id).then(({ data }) => data), [workspace.id]);
  return (
    <>
      <PageHead title={t('Database ERD')} sub={t('Import a Prisma schema, inspect its tables and relations, and export it again.')} />
      <LoadState i18n={i18n} state={state}>
        {(schemas) =>
          schemas.length === 0 ? (
            <Empty title={t('No schemas yet')}>
              <p>{canEdit ? t('Import your schema.prisma to see its tables, columns, relations, indexes and enums.') : t('Editors import schemas. Nothing to show yet.')}</p>
            </Empty>
          ) : (
            <ul class="erd-list">
              {schemas.map((schema) => (
                <li key={schema.id}>
                  <a class="ap-link" href={l(`/dashboard/erd?id=${schema.id}`)}>
                    {schema.name}
                  </a>
                  <span class="ap-hint">
                    {t('{count} tables', { count: schema.tableCount })} · {t('Updated {date}', { date: formatDate(schema.updatedAt, lang) })}
                  </span>
                </li>
              ))}
            </ul>
          )
        }
      </LoadState>
      {canEdit && (
        <section class="ap-section" aria-labelledby="erd-new-title">
          <h2 id="erd-new-title">{t('New schema')}</h2>
          <p class="ap-hint">{t('Leave the schema empty to start from nothing. Nothing is applied to a database.')}</p>
          <NewSchema i18n={i18n} workspaceId={workspace.id} />
        </section>
      )}
    </>
  );
}

function TableView({ i18n, table, document }: { i18n: AppI18n; table: ErdTable; document: ErdDocument }) {
  const { t } = i18n;
  const key = new Set(primaryKeyOf(table));
  const enums = new Set(document.enums.map((item) => item.name));
  const outgoing = document.relations.filter((relation) => relation.fromTable === table.name);
  const incoming = document.relations.filter((relation) => relation.toTable === table.name);
  return (
    <details class="erd-table" id={`table-${table.name}`}>
      <summary>
        <strong>{table.name}</strong>
        {table.dbName && <code>{table.dbName}</code>}
        <span class="ap-hint">{t('{count} columns', { count: table.columns.length })}</span>
      </summary>
      <div class="ap-table-wrap">
        <table class="ap-table">
          <caption class="sr-only">{t('Columns of {table}', { table: table.name })}</caption>
          <thead>
            <tr>
              <th scope="col">{t('Column')}</th>
              <th scope="col">{t('Type')}</th>
              <th scope="col">{t('Attributes')}</th>
              <th scope="col">{t('Default')}</th>
            </tr>
          </thead>
          <tbody>
            {table.columns.map((column) => (
              <tr key={column.name}>
                <th scope="row">
                  {column.name}
                  {column.dbName && <small> {column.dbName}</small>}
                </th>
                <td data-label={t('Type')}>
                  <code>{columnType(column)}</code>
                  {enums.has(column.type) && <span class="ap-pill">{t('Enum')}</span>}
                </td>
                <td data-label={t('Attributes')}>
                  {[key.has(column.name) && t('Primary key'), column.unique && t('Unique'), column.updatedAt && t('Updated at')].filter(Boolean).join(', ') || '–'}
                </td>
                <td data-label={t('Default')}>{column.default ? <code>{column.default}</code> : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(table.indexes?.length ?? 0) > 0 && (
        <>
          <h4 class="ap-kicker">{t('Indexes')}</h4>
          <ul class="ap-events">
            {table.indexes!.map((index) => (
              <li key={index.columns.join(',')}>
                <code>({index.columns.join(', ')})</code> {index.unique ? t('Unique') : null} {index.name && <span class="ap-hint">{index.name}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
      {outgoing.length + incoming.length > 0 && (
        <>
          <h4 class="ap-kicker">{t('Relations')}</h4>
          <ul class="ap-events">
            {[...outgoing, ...incoming].map((relation) => (
              <li key={relationLabel(relation)}>
                <code>{relationLabel(relation)}</code>
                {relation.onDelete && <span class="ap-hint"> {t('On delete: {action}', { action: relation.onDelete })}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}

function SchemaDetail({ i18n, workspace, id }: Ready & { id: string }) {
  const { t, l, lang } = i18n;
  const canEdit = workspace.role !== 'VIEWER';
  const canDelete = workspace.role === 'OWNER' || workspace.role === 'ADMIN';
  const state = useLoad(async () => {
    // `lint` adds foreign key indexes and relation checks; older servers only have `issues`.
    const [schema, issues] = await Promise.all([
      api.erdSchema(id),
      api.erdLint(id).then(
        ({ data }) => data,
        () => api.erdIssues(id).then(({ data }) => data, () => [] as ErdIssue[]),
      ),
    ]);
    return { schema, issues };
  }, [id]);
  // Workspace databases for introspection and migrations; a failed read only hides those forms.
  const databases = useLoad(() => api.integrations(workspace.id, 'DATABASE').then(({ data }) => data, () => [] as Integration[]), [workspace.id]);
  const [filter, setFilter] = useState('');

  return (
    <>
      <BackLink href={l('/dashboard/erd')}>{t('All schemas')}</BackLink>
      <LoadState i18n={i18n} state={state}>
        {({ schema, issues }) => {
          const stats = documentStats(schema.document);
          const query = filter.trim().toLowerCase();
          const tables = query ? schema.document.tables.filter((table) => table.name.toLowerCase().includes(query) || table.columns.some((column) => column.name.toLowerCase().includes(query))) : schema.document.tables;
          return (
            <>
              <PageHead title={schema.name} sub={t('Version {version} · updated {date}', { version: schema.version, date: formatDate(schema.updatedAt, lang) })}>
                <ExportButton i18n={i18n} schema={schema} />
              </PageHead>
              <dl class="ap-facts">
                <div>
                  <dt>{t('Tables')}</dt>
                  <dd>{stats.tables}</dd>
                </div>
                <div>
                  <dt>{t('Columns')}</dt>
                  <dd>{stats.columns}</dd>
                </div>
                <div>
                  <dt>{t('Relations')}</dt>
                  <dd>{stats.relations}</dd>
                </div>
                <div>
                  <dt>{t('Enums')}</dt>
                  <dd>{stats.enums}</dd>
                </div>
              </dl>
              {issues.length > 0 && (
                <section class="ap-section" aria-labelledby="erd-problems">
                  <h2 id="erd-problems">{t('Problems')}</h2>
                  <ul class="erd-issues">
                    {issues.map((issue) => (
                      <li key={`${issue.path}-${issue.message}`}>
                        <code>{issue.path}</code> {issue.message}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <section class="ap-section" aria-labelledby="erd-tables">
                <h2 id="erd-tables">{t('Tables')}</h2>
                {stats.tables === 0 ? (
                  <p class="ap-none">{canEdit ? t('This schema is empty. Import a schema.prisma below.') : t('This schema is empty.')}</p>
                ) : (
                  <>
                    <label class="ag-filter erd-filter">
                      <span class="sr-only">{t('Find a table or column')}</span>
                      <input class="input" type="search" placeholder={t('Find a table or column')} value={filter} onInput={(event) => setFilter(event.currentTarget.value)} />
                    </label>
                    {tables.length === 0 ? (
                      <p class="ap-none">{t('No table or column matches.')}</p>
                    ) : (
                      tables.map((table) => <TableView key={table.name} i18n={i18n} table={table} document={schema.document} />)
                    )}
                  </>
                )}
              </section>
              {schema.document.enums.length > 0 && (
                <section class="ap-section" aria-labelledby="erd-enums">
                  <h2 id="erd-enums">{t('Enums')}</h2>
                  <ul class="ap-events">
                    {schema.document.enums.map((item) => (
                      <li key={item.name}>
                        <strong>{item.name}</strong> <code>{item.values.join(' · ')}</code>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <VersionsSection i18n={i18n} schema={schema} />
              {canEdit && <IntrospectSection i18n={i18n} schema={schema} databases={databases.data ?? []} onSaved={state.reload} />}
              <MigrationsSection i18n={i18n} schema={schema} databases={databases.data ?? []} role={workspace.role} />
              {canEdit && <AssistantSection i18n={i18n} schema={schema} onSaved={state.reload} />}
              {canEdit && (
                <section class="ap-section" aria-labelledby="erd-manage">
                  <h2 id="erd-manage">{t('Manage')}</h2>
                  <RenameSchema i18n={i18n} schema={schema} onSaved={state.reload} />
                  <ReimportSchema i18n={i18n} schema={schema} onSaved={state.reload} />
                  {canDelete && <DeleteSchema i18n={i18n} schema={schema} />}
                </section>
              )}
            </>
          );
        }}
      </LoadState>
    </>
  );
}

function ExportButton({ i18n, schema }: { i18n: AppI18n; schema: ErdSchema }) {
  const { t } = i18n;
  const run = useAction(i18n);
  return (
    <>
      <button
        type="button"
        class="btn btn-ghost"
        disabled={run.busy || schema.document.tables.length + schema.document.enums.length === 0}
        onClick={() =>
          void run.run(async () => {
            const { source } = await api.exportPrisma(schema.id);
            download('schema.prisma', source);
          })
        }
      >
        <Download size={15} /> {t('Export Prisma schema')}
      </button>
      {run.error && <ErrorNote i18n={i18n} error={run.error} />}
    </>
  );
}

/** A 409 means someone saved first: reload and keep the person's input. */
const conflictText = (t: AppI18n['t'], reason: unknown) =>
  (reason as ApiError | undefined)?.code === 'ERD_VERSION_CONFLICT' ? t('Someone saved this schema first. It was reloaded; try again.') : '';

function RenameSchema({ i18n, schema, onSaved }: { i18n: AppI18n; schema: ErdSchema; onSaved: () => Promise<void> }) {
  const { t } = i18n;
  const [name, setName] = useState(schema.name);
  const save = useAction(i18n);
  const [done, setDone] = useState('');
  useEffect(() => setName(schema.name), [schema.name]);
  return (
    <form
      class="ap-inline-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim() || name.trim() === schema.name) return;
        setDone('');
        void save.run(async () => {
          try {
            await api.updateErdSchema(schema.id, schema.version, { name: name.trim() });
            setDone(t('Schema renamed.'));
          } finally {
            await onSaved();
          }
        });
      }}
    >
      <Field t={t} id="erd-rename" label={t('Schema name')}>
        <input id="erd-rename" class="input" required maxLength={100} value={name} disabled={save.busy} onInput={(event) => setName(event.currentTarget.value)} />
      </Field>
      <button class="btn btn-ghost" disabled={save.busy}>
        {t('Rename')}
      </button>
      <span role="status" class="ap-hint">
        {done || conflictText(t, save.reason)}
      </span>
      {save.error && !conflictText(t, save.reason) && <ErrorNote i18n={i18n} error={save.error} />}
    </form>
  );
}

function ReimportSchema({ i18n, schema, onSaved }: { i18n: AppI18n; schema: ErdSchema; onSaved: () => Promise<void> }) {
  const { t } = i18n;
  const [source, setSource] = useState('');
  const save = useAction(i18n);
  const [done, setDone] = useState('');
  return (
    <details class="ag-add" open={schema.document.tables.length === 0}>
      <summary>{schema.document.tables.length === 0 ? t('Import Prisma schema') : t('Replace with another schema.prisma')}</summary>
      <form
        class="ap-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!source.trim() || save.busy) return;
          setDone('');
          void save.run(async () => {
            try {
              await api.importPrisma(schema.id, schema.version, source);
              setSource('');
              setDone(t('Schema imported. Tables that still exist kept their place.'));
            } finally {
              // A conflict reloads too, so the next try sends the current version.
              await onSaved();
            }
          });
        }}
      >
        <div class="ap-wide">
          <PrismaSource i18n={i18n} id="erd-import" value={source} onChange={setSource} disabled={save.busy} />
        </div>
        {save.reason !== undefined && !conflictText(t, save.reason) && (
          <div class="ap-wide">
            <ErdError i18n={i18n} error={save.reason} />
          </div>
        )}
        <div class="ap-save ap-wide">
          <button class="btn btn-accent" disabled={save.busy || !source.trim()}>
            <Upload size={15} /> {save.busy ? t('Importing…') : t('Import Prisma schema')}
          </button>
          <span role="status">{done || conflictText(t, save.reason)}</span>
        </div>
      </form>
    </details>
  );
}

function DeleteSchema({ i18n, schema }: { i18n: AppI18n; schema: ErdSchema }) {
  const { t, l } = i18n;
  const [confirming, setConfirming] = useState(false);
  const remove = useAction(i18n);
  return (
    <div class="ap-actions erd-delete">
      {confirming ? (
        <>
          <span>{t('Delete {name}? This can’t be undone.', { name: schema.name })}</span>
          <button
            type="button"
            class="btn btn-accent btn-sm"
            disabled={remove.busy}
            onClick={() =>
              void remove.run(async () => {
                await api.deleteErdSchema(schema.id);
                window.location.assign(l('/dashboard/erd'));
              })
            }
          >
            {t('Delete')}
          </button>
          <button type="button" class="btn btn-quiet btn-sm" onClick={() => setConfirming(false)}>
            {t('Cancel')}
          </button>
        </>
      ) : (
        <button type="button" class="btn btn-quiet btn-sm" onClick={() => setConfirming(true)}>
          {t('Delete schema')}
        </button>
      )}
      {remove.error && <ErrorNote i18n={i18n} error={remove.error} />}
    </div>
  );
}

export default function ErdView({ lang }: LangProps) {
  return (
    <WithWorkspace lang={lang}>
      {(ready) => {
        const id = new URLSearchParams(window.location.search).get('id');
        return id ? <SchemaDetail {...ready} id={id} /> : <SchemaList {...ready} />;
      }}
    </WithWorkspace>
  );
}
