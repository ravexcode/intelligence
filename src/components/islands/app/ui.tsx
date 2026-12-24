import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { ArrowLeft, LoaderCircle, TriangleAlert } from 'lucide-preact';
import { appI18n, type AppI18n } from '../../../i18n/app';
import type { Locale } from '../../../i18n/core';
import { errorMessage, errorTextMessage, type ApiError, type Workspace } from '../../../lib/api';
import { createWorkspace, loadSession, type Session } from '../../../lib/session';

export type Ready = { i18n: AppI18n; workspace: Workspace; session: Session };

/** Loads data and optionally refreshes it while the tab is visible. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[], pollMs = 0) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<unknown>();
  const latest = useRef(load);
  latest.current = load;
  const request = useRef(0);

  const reload = useCallback(async () => {
    const id = ++request.current;
    try {
      const result = await latest.current();
      if (id !== request.current) return; // A newer request won.
      setData(() => result);
      setError(undefined);
    } catch (reason) {
      if (id === request.current) setError(reason);
    }
  }, []);

  useEffect(() => {
    setData(undefined);
    void reload();
    return () => void request.current++;
  }, deps);

  useEffect(() => {
    if (!pollMs) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void reload();
    }, pollMs);
    return () => clearInterval(timer);
  }, [pollMs, reload]);

  return { data, error, reload };
}

/** Runs one action at a time and keeps its error text and the raw error. */
export function useAction({ t }: AppI18n) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reason, setReason] = useState<unknown>();
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    setReason(undefined);
    try {
      await action();
      return true;
    } catch (cause) {
      setError(errorMessage(cause, t));
      setReason(cause);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, reason, run };
}

export function Loading({ t }: Pick<AppI18n, 't'>) {
  return (
    <p class="ap-loading" role="status">
      <LoaderCircle size={18} class="ap-spin" /> {t('Loading…')}
    </p>
  );
}

export function ErrorNote({ i18n, error, retry }: { i18n: AppI18n; error: unknown; retry?: () => void }) {
  const text = typeof error === 'string' ? errorTextMessage(error, i18n.t) : errorMessage(error, i18n.t);
  return (
    <div class="ap-error" role="alert">
      <TriangleAlert size={16} />
      <span>{text}</span>
      {retry && (
        <button type="button" class="btn btn-ghost btn-sm" onClick={retry}>
          {i18n.t('Try again')}
        </button>
      )}
    </div>
  );
}

const isForbidden = (error: unknown) => (error as ApiError | undefined)?.status === 403;

/** A block that never loaded. A 403 cannot be fixed by retrying, so it gets no button. */
export function SectionError({ i18n, error, retry }: { i18n: AppI18n; error: unknown; retry: () => void }) {
  if (isForbidden(error)) return <ErrorNote i18n={i18n} error={i18n.t('You don’t have access to this action.')} />;
  return <ErrorNote i18n={i18n} error={i18n.t('Couldn’t load this section.')} retry={retry} />;
}

export type Loaded<T> = { data: T | undefined; error: unknown; reload: () => Promise<void> };

/**
 * Loading, first failure and stale data for one block. Children only render
 * after a successful read, so an empty state never stands in for an error;
 * a later failed refresh keeps the last data and says so.
 */
export function LoadState<T>({
  i18n,
  state: { data, error, reload },
  children,
}: {
  i18n: AppI18n;
  state: Loaded<T>;
  children: (data: T) => ComponentChildren;
}) {
  if (data === undefined) {
    return error === undefined ? <Loading t={i18n.t} /> : <SectionError i18n={i18n} error={error} retry={() => void reload()} />;
  }
  return (
    <>
      {error !== undefined && !isForbidden(error) && (
        <p class="ap-stale" role="status">
          <TriangleAlert size={15} aria-hidden="true" />
          <span>{i18n.t('Couldn’t refresh. Showing previous data.')}</span>
          <button type="button" class="ap-link" onClick={() => void reload()}>
            {i18n.t('Try again')}
          </button>
        </p>
      )}
      {children(data)}
    </>
  );
}

/** Only the loading, error and stale notes of a block whose content renders elsewhere. */
export function LoadStatus<T>({ i18n, state }: { i18n: AppI18n; state: Loaded<T> }) {
  return (
    <LoadState i18n={i18n} state={state}>
      {() => null}
    </LoadState>
  );
}

/** A titled section of a page that loads on its own; the title stays while it loads. */
export function Block<T>({
  i18n,
  state,
  id,
  title,
  actions,
  class: className = 'ap-section',
  children,
}: {
  i18n: AppI18n;
  state: Loaded<T>;
  id: string;
  title: string;
  actions?: ComponentChildren;
  class?: string;
  children: (data: T) => ComponentChildren;
}) {
  return (
    <section class={className} aria-labelledby={id} aria-busy={state.data === undefined && state.error === undefined}>
      {actions ? (
        <div class="ap-section-head">
          <h2 id={id}>{title}</h2>
          {actions}
        </div>
      ) : (
        <h2 id={id}>{title}</h2>
      )}
      <LoadState i18n={i18n} state={state}>
        {children}
      </LoadState>
    </section>
  );
}

/** Filters that match nothing: say so and offer the way back. */
export function NoResults({ t, clear }: { clear: () => void } & Pick<AppI18n, 't'>) {
  return (
    <Empty title={t('No results')}>
      <button type="button" class="btn btn-ghost" onClick={clear}>
        {t('Clear filters')}
      </button>
    </Empty>
  );
}

export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: ComponentChildren }) {
  return (
    <header class="ap-head">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div class="ap-actions">{children}</div>}
    </header>
  );
}

/** A titled block of a settings page, with its explanation beside the form. */
export function Section({ id, title, text, children }: { id: string; title: string; text?: string; children: ComponentChildren }) {
  return (
    <section class="ap-setting" id={id}>
      <div>
        <h2>{title}</h2>
        {text && <p>{text}</p>}
      </div>
      <div>{children}</div>
    </section>
  );
}

/** Submit button of a settings form, with its result next to it. */
export function SaveRow({ t, label, busy, editable, saved }: { label: string; busy: boolean; editable: boolean; saved: string } & Pick<AppI18n, 't'>) {
  return (
    <div class="ap-save">
      <button class="btn btn-accent" disabled={busy || !editable}>{label}</button>
      <span role="status">{editable ? saved : t('You can’t change this yet. The API needs an update.')}</span>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ComponentChildren }) {
  return (
    <div class="ap-empty">
      <h2>{title}</h2>
      {children}
    </div>
  );
}

/** A labelled form field whose error sits right under it. */
export function Field({
  id,
  label,
  hint,
  invalid,
  t,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  invalid?: boolean;
  children: ComponentChildren;
} & Pick<AppI18n, 't'>) {
  return (
    <div class="field">
      <label class="label" for={id}>
        {label}
      </label>
      {children}
      {hint && !invalid && (
        <p class="ap-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {invalid && (
        <p class="ap-field-error" id={`${id}-error`}>
          {t('Check this value.')}
        </p>
      )}
    </div>
  );
}

/** Back link at the top of a detail view. */
export function BackLink({ href, children }: { href: string; children: ComponentChildren }) {
  return (
    <a class="ap-back" href={href}>
      <ArrowLeft size={15} /> {children}
    </a>
  );
}

const STATUS: Record<string, { tone: string; label: string }> = {
  QUEUED: { tone: 'idle', label: 'Queued' },
  PENDING: { tone: 'idle', label: 'Pending' },
  SKIPPED: { tone: 'idle', label: 'Skipped' },
  CANCELLED: { tone: 'idle', label: 'Cancelled' },
  RUNNING: { tone: 'live', label: 'Running' },
  WAITING_APPROVAL: { tone: 'wait', label: 'Waiting for approval' },
  SUCCEEDED: { tone: 'done', label: 'Succeeded' },
  APPROVED: { tone: 'done', label: 'Approved' },
  FAILED: { tone: 'fail', label: 'Failed' },
  REJECTED: { tone: 'fail', label: 'Rejected' },
};

export function Status({ value, t }: { value: string } & Pick<AppI18n, 't'>) {
  const status = STATUS[value];
  return <span class={`ap-status ${status?.tone ?? 'idle'}`}>{status ? t(status.label) : value}</span>;
}

export function formatDate(value: string | null, lang: Locale): string {
  if (!value) return '–';
  return new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

export function formatCost(value: string | number | null): string {
  const amount = Number(value ?? 0);
  return `$${amount.toFixed(amount > 0 && amount < 0.1 ? 4 : 2)}`;
}

export function formatDuration(start: string | null, end: string | null): string {
  if (!start) return '–';
  const seconds = Math.max(0, Math.round(((end ? Date.parse(end) : Date.now()) - Date.parse(start)) / 1000));
  if (seconds < 60) return `${seconds} s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
  return `${Math.floor(seconds / 3600)} h ${Math.floor((seconds % 3600) / 60)} min`;
}

export function NewWorkspaceForm({ i18n }: { i18n: AppI18n }) {
  const { t } = i18n;
  const [name, setName] = useState('');
  const { busy, error, run } = useAction(i18n);
  return (
    <form
      class="ap-inline-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim()) void run(() => createWorkspace(name.trim()));
      }}
    >
      <div class="field">
        <label class="label" for="ws-name">
          {t('Workspace name')}
        </label>
        <input
          id="ws-name"
          class="input"
          required
          maxLength={80}
          value={name}
          onInput={(event) => setName(event.currentTarget.value)}
        />
      </div>
      <button class="btn btn-accent" disabled={busy}>
        {t('Create workspace')}
      </button>
      {error && <ErrorNote i18n={i18n} error={error} />}
    </form>
  );
}

/** Accounts without a workspace start with the guided setup. */
function GoToGetStarted({ i18n }: { i18n: AppI18n }) {
  useEffect(() => window.location.replace(i18n.l('/get-started')), []);
  return <Loading t={i18n.t} />;
}

/** Waits for the session and a workspace before rendering a view. */
export function WithWorkspace({ lang, children }: { lang: Locale; children: (ready: Ready) => ComponentChildren }) {
  const i18n = appI18n(lang);
  const { data: session, error, reload } = useLoad(loadSession, []);
  if (error) return <ErrorNote i18n={i18n} error={error} retry={() => void reload()} />;
  if (!session) return <Loading t={i18n.t} />;
  if (!session.workspace) {
    return <GoToGetStarted i18n={i18n} />;
  }
  return <>{children({ i18n, workspace: session.workspace, session })}</>;
}
