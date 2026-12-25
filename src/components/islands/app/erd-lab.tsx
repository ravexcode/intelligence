import { useState } from 'preact/hooks';
import { Download, Sparkles, TriangleAlert } from 'lucide-preact';
import type { AppI18n } from '../../../i18n/app';
import {
  api,
  type ApiError,
  type ErdDiffSide,
  type ErdIntrospection,
  type ErdIssue,
  type ErdProposal,
  type ErdSchema,
  type ErdSql,
  type Integration,
  type SchemaChange,
  type SchemaMigration,
  type WorkspaceRole,
} from '../../../lib/api';
import { ErrorNote, Field, LoadState, formatCost, formatDate, useAction, useLoad } from './ui';

/**
 * ERD phase 2 (C60-C62, C64): versions, diff and SQL, read-only introspection,
 * migrations that a person approves before anything touches a database, and
 * the assistant, which only proposes. Server `reason` texts are Spanish, so a
 * change is described here from its `kind`.
 */

/** English text per change kind; `{table}`, `{column}`, `{enum}` and `{value}` are filled in. */
export const CHANGE_TEXT: Record<string, string> = {
  create_enum: 'Create enum {enum}',
  drop_enum: 'Drop enum {enum}',
  add_enum_value: 'Add {value} to enum {enum}',
  recreate_enum: 'Rebuild enum {enum} without some values',
  create_table: 'Create table {table}',
  drop_table: 'Drop table {table}',
  add_column: 'Add column {table}.{column}',
  drop_column: 'Drop column {table}.{column}',
  alter_column_type: 'Change the type of {table}.{column}',
  alter_column_nullability: 'Change whether {table}.{column} accepts empty values',
  alter_column_default: 'Change the default of {table}.{column}',
  drop_primary_key: 'Remove the primary key of {table}',
  add_primary_key: 'Set the primary key of {table}',
  create_index: 'Create an index on {table}',
  drop_index: 'Drop an index on {table}',
  add_foreign_key: 'Add a foreign key on {table}',
  drop_foreign_key: 'Drop a foreign key on {table}',
};

const nameOf = (value: unknown): string => (typeof value === 'string' ? value : typeof (value as { name?: unknown })?.name === 'string' ? (value as { name: string }).name : '');

/** "Drop column User.email", translated. Unknown kinds show the kind itself. */
export function changeText(t: AppI18n['t'], change: SchemaChange): string {
  const text = CHANGE_TEXT[change.kind];
  if (!text) return change.kind;
  return t(text, { table: nameOf(change.table), column: nameOf(change.column), enum: change.enum ?? '', value: typeof change.value === 'string' ? change.value : '' });
}

/** A migration can be approved once every name it lists is confirmed. */
export const allConfirmed = (required: string[], confirmed: Set<string>) => required.every((name) => confirmed.has(name));

function download(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Changes with the ones that can lose data marked, in words and not only by color. */
export function ChangeList({ i18n, changes }: { i18n: AppI18n; changes: SchemaChange[] }) {
  const { t } = i18n;
  if (changes.length === 0) return <p class="ap-none">{t('No differences.')}</p>;
  return (
    <ul class="ap-events erd-changes">
      {changes.map((change, index) => (
        <li key={`${change.kind}-${index}`} class={change.destructive ? 'destructive' : ''}>
          {change.destructive && (
            <span class="ap-pill">
              <TriangleAlert size={12} aria-hidden="true" /> {t('Can lose data')}
            </span>
          )}{' '}
          {changeText(t, change)}
        </li>
      ))}
    </ul>
  );
}

function DestructiveNote({ i18n }: { i18n: AppI18n }) {
  return (
    <p class="ap-note erd-warn" role="note">
      <TriangleAlert size={15} aria-hidden="true" /> {i18n.t('Some changes delete tables, columns or enum values, or fail when rows exist. Review them before going on.')}
    </p>
  );
}

function SqlBlock({ i18n, sql }: { i18n: AppI18n; sql: ErdSql }) {
  const { t } = i18n;
  return (
    <>
      {sql.warnings.length > 0 && (
        <ul class="erd-issues">
          {sql.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}
      <pre class="ap-output" tabIndex={0} aria-label={t('SQL from {from} to {to}', { from: sql.from, to: sql.to })}>
        {sql.sql || t('-- No statements')}
      </pre>
      <button type="button" class="btn btn-ghost btn-sm" disabled={!sql.sql} onClick={() => download(`migration-${sql.from}-${sql.to}.sql`, sql.sql)}>
        <Download size={14} /> {t('Download SQL')}
      </button>
    </>
  );
}

const sideValue = (side: string): ErdDiffSide | undefined => (side === 'current' || side === 'previous' ? undefined : side === 'empty' ? { empty: true } : { version: Number(side) });

/** Compare two versions (or the empty schema) and see the SQL. Nothing runs anywhere. */
export function VersionsSection({ i18n, schema }: { i18n: AppI18n; schema: ErdSchema }) {
  const { t, lang } = i18n;
  const versions = useLoad(() => api.erdVersions(schema.id).then(({ data }) => data), [schema.id, schema.version]);
  const [from, setFrom] = useState('previous');
  const [to, setTo] = useState('current');
  const [result, setResult] = useState<ErdSql | null>(null);
  const compare = useAction(i18n);
  return (
    <section class="ap-section" aria-labelledby="erd-versions">
      <h2 id="erd-versions">{t('Versions and SQL')}</h2>
      <p class="ap-hint">{t('Every save is a version. Compare two of them and read the SQL. Nothing is applied.')}</p>
      <LoadState i18n={i18n} state={versions}>
        {(list) => (
          <form
            class="ap-form"
            onSubmit={(event) => {
              event.preventDefault();
              setResult(null);
              void compare.run(async () => {
                const fromSide = sideValue(from);
                const toSide = sideValue(to);
                setResult(await api.erdSql(schema.id, { ...(fromSide ? { from: fromSide } : {}), ...(toSide ? { to: toSide } : {}) }));
              });
            }}
          >
            <Field t={t} id="erd-from" label={t('From')}>
              <select id="erd-from" class="select" value={from} onChange={(event) => setFrom(event.currentTarget.value)}>
                <option value="previous">{t('Previous version')}</option>
                <option value="empty">{t('Empty schema')}</option>
                {list.map((item) => (
                  <option key={item.version} value={String(item.version)}>
                    {t('Version {version} · {date}', { version: item.version, date: formatDate(item.createdAt, lang) })}
                  </option>
                ))}
              </select>
            </Field>
            <Field t={t} id="erd-to" label={t('To')}>
              <select id="erd-to" class="select" value={to} onChange={(event) => setTo(event.currentTarget.value)}>
                <option value="current">{t('Current version')}</option>
                {list.map((item) => (
                  <option key={item.version} value={String(item.version)}>
                    {t('Version {version} · {date}', { version: item.version, date: formatDate(item.createdAt, lang) })}
                  </option>
                ))}
              </select>
            </Field>
            {compare.error && <ErrorNote i18n={i18n} error={compare.error} />}
            <div class="ap-save ap-wide">
              <button class="btn btn-ghost" disabled={compare.busy}>
                {compare.busy ? t('Comparing…') : t('Compare')}
              </button>
            </div>
          </form>
        )}
      </LoadState>
      {result && (
        <div class="erd-result" role="region" aria-label={t('Comparison')}>
          {result.destructive && <DestructiveNote i18n={i18n} />}
          <h3 class="ap-kicker">{t('Changes')}</h3>
          <ChangeList i18n={i18n} changes={result.changes} />
          <h3 class="ap-kicker">{t('SQL')}</h3>
          <SqlBlock i18n={i18n} sql={result} />
        </div>
      )}
    </section>
  );
}

function DatabaseSelect({ i18n, id, label, hint, items, value, onChange }: { i18n: AppI18n; id: string; label: string; hint?: string; items: Integration[]; value: string; onChange: (value: string) => void }) {
  return (
    <Field t={i18n.t} id={id} label={label} hint={hint}>
      <select id={id} class="select" required value={value} onChange={(event) => onChange(event.currentTarget.value)} aria-describedby={hint ? `${id}-hint` : undefined}>
        <option value="">{i18n.t('Choose a database')}</option>
        {items.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
            {item.hint ? ` · ${item.hint}` : ''}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** Reads a live database with a read-only integration and compares it with the saved schema. */
export function IntrospectSection({ i18n, schema, databases, onSaved }: { i18n: AppI18n; schema: ErdSchema; databases: Integration[]; onSaved: () => Promise<void> }) {
  const { t } = i18n;
  const [integrationId, setIntegrationId] = useState('');
  const [result, setResult] = useState<ErdIntrospection | null>(null);
  const [replacing, setReplacing] = useState(false);
  const read = useAction(i18n);
  const replace = useAction(i18n);
  const [done, setDone] = useState('');
  return (
    <section class="ap-section" aria-labelledby="erd-introspect">
      <h2 id="erd-introspect">{t('Read a database')}</h2>
      <p class="ap-hint">{t('Reads the tables of a workspace database with a read-only connection and lists what differs from this schema. The database is not changed.')}</p>
      {databases.length === 0 ? (
        <p class="ap-none">{t('Add a database in Team settings first.')}</p>
      ) : (
        <form
          class="ap-inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!integrationId) return;
            setResult(null);
            setDone('');
            void read.run(async () => setResult(await api.introspectErd(schema.id, integrationId)));
          }}
        >
          <DatabaseSelect i18n={i18n} id="erd-db" label={t('Database')} items={databases} value={integrationId} onChange={setIntegrationId} />
          <button class="btn btn-ghost" disabled={read.busy || !integrationId}>
            {read.busy ? t('Reading…') : t('Read database')}
          </button>
          {read.error && <ErrorNote i18n={i18n} error={read.error} />}
        </form>
      )}
      {result && (
        <div class="erd-result" role="region" aria-label={t('Database compared with the schema')}>
          <p class="ap-hint">{t('{count} tables found. Changes that would bring the database to this schema:', { count: result.document.tables.length })}</p>
          {result.warnings.length > 0 && (
            <ul class="erd-issues">
              {result.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}
          {result.destructive && <DestructiveNote i18n={i18n} />}
          <ChangeList i18n={i18n} changes={result.changes} />
          <div class="ap-actions">
            {replacing ? (
              <>
                <span>{t('Replace this schema with the tables of the database? A new version is saved; earlier ones stay.')}</span>
                <button
                  type="button"
                  class="btn btn-accent btn-sm"
                  disabled={replace.busy}
                  onClick={() =>
                    void replace.run(async () => {
                      try {
                        await api.updateErdSchema(schema.id, schema.version, { document: result.document });
                        setReplacing(false);
                        setResult(null);
                        setDone(t('Schema replaced with the database.'));
                      } finally {
                        await onSaved();
                      }
                    })
                  }
                >
                  {t('Replace schema')}
                </button>
                <button type="button" class="btn btn-quiet btn-sm" onClick={() => setReplacing(false)}>
                  {t('Cancel')}
                </button>
              </>
            ) : (
              <button type="button" class="btn btn-ghost btn-sm" onClick={() => setReplacing(true)}>
                {t('Use the database as the schema')}
              </button>
            )}
          </div>
          {replace.error && <ErrorNote i18n={i18n} error={replace.error} />}
        </div>
      )}
      {done && <p role="status" class="ap-hint">{done}</p>}
    </section>
  );
}

export const MIGRATION_STATUS: Record<string, string> = {
  PROPOSED: 'Proposed',
  APPROVED: 'Approved',
  APPLYING: 'Applying',
  APPLIED: 'Applied',
  REJECTED: 'Rejected',
  FAILED: 'Failed',
};

/** Server text of SCHEMA_DRIFT or MIGRATION_FAILED, kept in `details.error`. */
const migrationFailure = (reason: unknown): string => {
  const details = (reason as ApiError | undefined)?.details as { error?: unknown } | undefined;
  return typeof details?.error === 'string' ? details.error : '';
};

function MigrationItem({ i18n, schema, migration, canAdmin, onChanged }: { i18n: AppI18n; schema: ErdSchema; migration: SchemaMigration; canAdmin: boolean; onChanged: () => Promise<void> }) {
  const { t, lang } = i18n;
  const [confirmed, setConfirmed] = useState<Set<string>>(new Set());
  const [applying, setApplying] = useState(false);
  const act = useAction(i18n);
  const toggle = (name: string, on: boolean) =>
    setConfirmed((current) => {
      const next = new Set(current);
      if (on) next.add(name);
      else next.delete(name);
      return next;
    });
  const ready = !migration.destructive || allConfirmed(migration.confirmationRequired, confirmed);
  const detail = migrationFailure(act.reason);
  return (
    <details class="erd-table erd-migration" open={migration.status === 'PROPOSED' || migration.status === 'APPROVED'}>
      <summary>
        <strong>{t('To version {version}', { version: migration.targetVersion })}</strong>
        <span class="ap-pill">{t(MIGRATION_STATUS[migration.status] ?? migration.status)}</span>
        {migration.destructive && (
          <span class="ap-pill">
            <TriangleAlert size={12} aria-hidden="true" /> {t('Can lose data')}
          </span>
        )}
        <span class="ap-hint">{formatDate(migration.createdAt, lang)}</span>
      </summary>
      {migration.error && <p class="ap-error">{migration.error}</p>}
      <h4 class="ap-kicker">{t('Changes')}</h4>
      <ChangeList i18n={i18n} changes={migration.changes} />
      <h4 class="ap-kicker">{t('SQL')}</h4>
      <pre class="ap-output" tabIndex={0}>
        {migration.sql}
      </pre>
      <p class="ap-hint">
        {t('Checksum')} <code>{migration.checksum.slice(0, 12)}</code>
      </p>
      {canAdmin && migration.status === 'PROPOSED' && (
        <div class="erd-approve">
          {migration.destructive && (
            <fieldset class="erd-confirm">
              <legend>{t('This migration deletes data. Confirm each item to approve it:')}</legend>
              {migration.confirmationRequired.map((name) => (
                <label key={name} class="ap-check">
                  <input type="checkbox" checked={confirmed.has(name)} onChange={(event) => toggle(name, event.currentTarget.checked)} />
                  <span>{t('I understand {name} loses data', { name })}</span>
                </label>
              ))}
            </fieldset>
          )}
          <div class="ap-actions">
            <button
              type="button"
              class="btn btn-accent btn-sm"
              disabled={act.busy || !ready}
              onClick={() =>
                void act.run(async () => {
                  await api.approveMigration(schema.id, migration.id, {
                    checksum: migration.checksum,
                    ...(migration.destructive ? { confirmDestructive: migration.confirmationRequired.filter((name) => confirmed.has(name)) } : {}),
                  });
                  await onChanged();
                })
              }
            >
              {t('Approve migration')}
            </button>
            <button
              type="button"
              class="btn btn-quiet btn-sm"
              disabled={act.busy}
              onClick={() =>
                void act.run(async () => {
                  await api.rejectMigration(schema.id, migration.id);
                  await onChanged();
                })
              }
            >
              {t('Reject')}
            </button>
          </div>
        </div>
      )}
      {canAdmin && migration.status === 'APPROVED' && (
        <div class="ap-actions">
          {applying ? (
            <>
              <span>{t('Run this SQL on the database now? It runs in one transaction and stops if the database changed.')}</span>
              <button
                type="button"
                class="btn btn-accent btn-sm"
                disabled={act.busy}
                onClick={() =>
                  void act.run(async () => {
                    try {
                      await api.applyMigration(schema.id, migration.id);
                    } finally {
                      setApplying(false);
                      await onChanged();
                    }
                  })
                }
              >
                {act.busy ? t('Applying…') : t('Apply migration')}
              </button>
              <button type="button" class="btn btn-quiet btn-sm" onClick={() => setApplying(false)}>
                {t('Cancel')}
              </button>
            </>
          ) : (
            <button type="button" class="btn btn-ghost btn-sm" onClick={() => setApplying(true)}>
              {t('Apply migration')}
            </button>
          )}
        </div>
      )}
      {act.error && <ErrorNote i18n={i18n} error={act.error} />}
      {detail && <p class="ap-hint">{detail}</p>}
    </details>
  );
}

/** Propose, approve, apply. Only owners and admins approve and apply. */
export function MigrationsSection({ i18n, schema, databases, role }: { i18n: AppI18n; schema: ErdSchema; databases: Integration[]; role: WorkspaceRole }) {
  const { t } = i18n;
  const canEdit = role !== 'VIEWER';
  const canAdmin = role === 'OWNER' || role === 'ADMIN';
  const state = useLoad(() => api.erdMigrations(schema.id).then(({ data }) => data), [schema.id]);
  const [readId, setReadId] = useState('');
  const [migrateId, setMigrateId] = useState('');
  const propose = useAction(i18n);
  return (
    <section class="ap-section" aria-labelledby="erd-migrations">
      <h2 id="erd-migrations">{t('Migrations')}</h2>
      <p class="ap-hint">{t('A migration is the SQL that brings a database to a version of this schema. An owner or admin approves it before it runs.')}</p>
      {canEdit && databases.length > 0 && (
        <details class="ag-add">
          <summary>{t('Propose a migration')}</summary>
          <form
            class="ap-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!readId || !migrateId) return;
              void propose.run(async () => {
                await api.proposeMigration(schema.id, { integrationId: readId, migrationIntegrationId: migrateId });
                await state.reload();
              });
            }}
          >
            <DatabaseSelect i18n={i18n} id="erd-read" label={t('Read with')} hint={t('Read-only connection, used to compare.')} items={databases} value={readId} onChange={setReadId} />
            <DatabaseSelect i18n={i18n} id="erd-migrate" label={t('Migrate with')} hint={t('A different connection allowed to change tables.')} items={databases} value={migrateId} onChange={setMigrateId} />
            {readId !== '' && readId === migrateId && <p class="ap-field-error ap-wide">{t('Choose two different databases: one to read, one allowed to migrate.')}</p>}
            {propose.error && <ErrorNote i18n={i18n} error={propose.error} />}
            <div class="ap-save ap-wide">
              <button class="btn btn-ghost" disabled={propose.busy || !readId || !migrateId || readId === migrateId}>
                {t('Propose for version {version}', { version: schema.version })}
              </button>
            </div>
          </form>
        </details>
      )}
      <LoadState i18n={i18n} state={state}>
        {(migrations) =>
          migrations.length === 0 ? (
            <p class="ap-none">{t('No migrations yet.')}</p>
          ) : (
            migrations.map((migration) => <MigrationItem key={migration.id} i18n={i18n} schema={schema} migration={migration} canAdmin={canAdmin} onChanged={state.reload} />)
          )
        }
      </LoadState>
    </section>
  );
}

/** Ask the assistant; save its proposal as a new version only if the person chooses to. */
export function AssistantSection({ i18n, schema, onSaved }: { i18n: AppI18n; schema: ErdSchema; onSaved: () => Promise<void> }) {
  const { t } = i18n;
  const [message, setMessage] = useState('');
  const [model, setModel] = useState('');
  const [proposal, setProposal] = useState<ErdProposal | null>(null);
  const [accept, setAccept] = useState(false);
  const ask = useAction(i18n);
  const save = useAction(i18n);
  const [done, setDone] = useState('');
  const stale = proposal !== null && proposal.baseVersion !== schema.version;
  return (
    <section class="ap-section" aria-labelledby="erd-assistant">
      <h2 id="erd-assistant">
        <Sparkles size={18} aria-hidden="true" /> {t('Schema assistant')}
      </h2>
      <p class="ap-hint">{t('Ask for a review or a change. The assistant only proposes; you decide what is saved. It uses the workspace model keys and counts toward the budget.')}</p>
      <form
        class="ap-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!message.trim() || !model.trim()) return;
          setProposal(null);
          setAccept(false);
          setDone('');
          void ask.run(async () => setProposal(await api.erdAssistant(schema.id, { message: message.trim(), model: model.trim() })));
        }}
      >
        <Field t={t} id="erd-ask" label={t('What do you need?')}>
          <textarea id="erd-ask" class="textarea" rows={3} maxLength={5000} required value={message} placeholder={t('Add a createdAt column to every table')} onInput={(event) => setMessage(event.currentTarget.value)} />
        </Field>
        <Field t={t} id="erd-model" label={t('Model')}>
          <input id="erd-model" class="input" required maxLength={100} value={model} placeholder="subq-savant-latest" onInput={(event) => setModel(event.currentTarget.value)} />
        </Field>
        {ask.error && <ErrorNote i18n={i18n} error={ask.error} />}
        <div class="ap-save ap-wide">
          <button class="btn btn-ghost" disabled={ask.busy}>
            {ask.busy ? t('Thinking…') : t('Ask')}
          </button>
        </div>
      </form>
      {proposal && (
        <div class="erd-result" role="region" aria-label={t('Proposal')}>
          <p class="ap-approval-message">{proposal.explanation}</p>
          <p class="ap-hint">{t('{count} operations · {cost}', { count: proposal.operations.length, cost: formatCost(proposal.cost) })}</p>
          {proposal.issues.length > 0 && <IssueList issues={proposal.issues} />}
          {proposal.proposedDocument && (
            <>
              {proposal.destructive && <DestructiveNote i18n={i18n} />}
              <ChangeList i18n={i18n} changes={proposal.changes} />
              {stale ? (
                <p class="ap-note">{t('The schema changed after this proposal. Ask again to apply it.')}</p>
              ) : (
                <>
                  {proposal.destructive && (
                    <label class="ap-check">
                      <input type="checkbox" checked={accept} onChange={(event) => setAccept(event.currentTarget.checked)} />
                      <span>{t('I reviewed the changes that lose data')}</span>
                    </label>
                  )}
                  <button
                    type="button"
                    class="btn btn-accent btn-sm"
                    disabled={save.busy || (proposal.destructive && !accept)}
                    onClick={() =>
                      void save.run(async () => {
                        try {
                          await api.updateErdSchema(schema.id, proposal.baseVersion, { document: proposal.proposedDocument! });
                          setProposal(null);
                          setDone(t('Proposal saved as a new version. No database was changed.'));
                        } finally {
                          await onSaved();
                        }
                      })
                    }
                  >
                    {t('Save as a new version')}
                  </button>
                </>
              )}
            </>
          )}
          {save.error && <ErrorNote i18n={i18n} error={save.error} />}
        </div>
      )}
      {done && <p role="status" class="ap-hint">{done}</p>}
    </section>
  );
}

export function IssueList({ issues }: { issues: ErdIssue[] }) {
  return (
    <ul class="erd-issues">
      {issues.map((issue) => (
        <li key={`${issue.path}-${issue.message}`}>
          <code>{issue.path}</code> {issue.message}
        </li>
      ))}
    </ul>
  );
}
