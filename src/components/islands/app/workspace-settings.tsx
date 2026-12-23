import { useState } from 'preact/hooks';
import type { AppI18n } from '../../../i18n/app';
import { api, type Integration, type ProviderInfo, type SavedSecret, type WorkspaceLimits, type WorkspaceRole } from '../../../lib/api';
import { SecretList } from './user-settings';
import { ConnectionTestForm } from './team-admin';
import { ErrorNote, Field, Loading, formatCost, formatDate, useAction, useLoad } from './ui';

/** Workspace limits (C10, C11) and workspace integrations (C12) for Team settings. */

export const canManageWorkspace = (role: WorkspaceRole) => role === 'OWNER' || role === 'ADMIN';

/** "50, 80, 100" -> [50, 80, 100]; null when a value is not a whole 1-100, repeats, or there are more than 5. */
export function parseThresholds(text: string): number[] | null {
  const parts = text.split(/[,\s]+/).filter(Boolean);
  if (parts.length > 5) return null;
  const values = parts.map(Number);
  if (values.some((value) => !Number.isInteger(value) || value < 1 || value > 100)) return null;
  if (new Set(values).size !== values.length) return null;
  return [...values].sort((a, b) => a - b);
}

/** "12.5" -> "12.5"; "" -> null (no limit); undefined when it is not an amount the server takes. */
export function parseBudget(text: string): string | null | undefined {
  const value = text.trim().replace(',', '.');
  if (!value) return null;
  return /^\d{1,8}(?:\.\d{1,6})?$/.test(value) ? value : undefined;
}

/** Share of the monthly budget already spent, 0-100; null without a budget. */
export function budgetShare(limits: Pick<WorkspaceLimits, 'monthlyBudget' | 'spent'>): number | null {
  if (limits.monthlyBudget === null) return null;
  const budget = Number(limits.monthlyBudget);
  if (budget <= 0) return 100;
  return Math.min(100, Math.round((Number(limits.spent) / budget) * 100));
}

/** A server without `/limits` (or a proxy page) must not break Team settings or Usage. */
export const isLimits = (value: unknown): value is WorkspaceLimits => {
  const limits = value as Partial<WorkspaceLimits> | null;
  return typeof limits?.spent === 'string' && Array.isArray(limits.alertThresholds) && Array.isArray(limits.alerts) && typeof limits.period?.start === 'string';
};

/** Spent against the budget this month. Shared by Team settings and Usage. */
export function BudgetMeter({ i18n, limits }: { i18n: AppI18n; limits: WorkspaceLimits }) {
  const { t, lang } = i18n;
  const share = budgetShare(limits);
  const month = new Intl.DateTimeFormat(lang, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(limits.period.start));
  return (
    <div class="ws-budget">
      <p>
        {limits.monthlyBudget === null
          ? t('{spent} spent in {month}. No monthly limit.', { spent: formatCost(limits.spent), month })
          : t('{spent} of {budget} spent in {month}.', { spent: formatCost(limits.spent), budget: formatCost(limits.monthlyBudget), month })}
      </p>
      {share !== null && (
        <div
          class={`ws-meter${limits.exhausted ? ' full' : share >= 80 ? ' high' : ''}`}
          role="meter"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={share}
          aria-label={t('Monthly budget used')}
        >
          <span style={{ width: `${share}%` }} />
        </div>
      )}
      {limits.exhausted && (
        <p class="ap-note" role="status">
          {limits.hardStop ? t('The budget is used up. New runs and tests are blocked until next month or until you raise it.') : t('The budget is used up. Runs continue because the hard stop is off.')}
        </p>
      )}
    </div>
  );
}

export function LimitsSection({ i18n, workspaceId }: { i18n: AppI18n; workspaceId: string }) {
  const { t, lang } = i18n;
  const state = useLoad(() => api.limits(workspaceId).then((value) => {
    if (!isLimits(value)) throw new Error(t('Couldn’t load this section.'));
    return value;
  }), [workspaceId]);
  const save = useAction(i18n);
  const [invalid, setInvalid] = useState<'' | 'budget' | 'thresholds'>('');
  const [saved, setSaved] = useState('');
  if (!state.data) return state.error ? <ErrorNote i18n={i18n} error={state.error} retry={() => void state.reload()} /> : <Loading t={t} />;
  const limits = state.data;

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget as HTMLFormElement);
    const budget = parseBudget(String(values.get('budget') ?? ''));
    const thresholds = parseThresholds(String(values.get('thresholds') ?? ''));
    setSaved('');
    if (budget === undefined) return setInvalid('budget');
    if (thresholds === null) return setInvalid('thresholds');
    setInvalid('');
    void save.run(async () => {
      await api.updateLimits(workspaceId, { monthlyBudget: budget, hardStop: values.get('hardStop') === 'on', alertThresholds: thresholds });
      await state.reload();
      setSaved(t('Limits saved.'));
    });
  };

  return (
    <>
      <BudgetMeter i18n={i18n} limits={limits} />
      <form class="ap-form" onSubmit={submit} onInput={() => setSaved('')}>
        <Field t={t} id="ws-budget" label={t('Monthly budget in USD (optional)')} hint={t('Counts model cost of runs, tests and the playground. Empty means no limit.')} invalid={invalid === 'budget'}>
          <input
            id="ws-budget"
            name="budget"
            class="input"
            inputMode="decimal"
            placeholder="100"
            defaultValue={limits.monthlyBudget ?? ''}
            aria-invalid={invalid === 'budget'}
            aria-describedby={invalid === 'budget' ? 'ws-budget-error' : 'ws-budget-hint'}
            disabled={save.busy}
          />
        </Field>
        <Field t={t} id="ws-thresholds" label={t('Email alerts at (% of the budget)')} hint={t('Up to 5 values from 1 to 100, separated by commas. Owners and admins get one email per threshold each month.')} invalid={invalid === 'thresholds'}>
          <input
            id="ws-thresholds"
            name="thresholds"
            class="input"
            placeholder="50, 80, 100"
            defaultValue={limits.alertThresholds.join(', ')}
            aria-invalid={invalid === 'thresholds'}
            aria-describedby={invalid === 'thresholds' ? 'ws-thresholds-error' : 'ws-thresholds-hint'}
            disabled={save.busy}
          />
        </Field>
        <label class="ap-check ap-wide">
          <input type="checkbox" name="hardStop" defaultChecked={limits.hardStop} disabled={save.busy} />
          <span>{t('Stop new runs and tests when the budget is used up')}</span>
        </label>
        {save.error && <ErrorNote i18n={i18n} error={save.error} />}
        <div class="ap-save ap-wide">
          <button class="btn btn-accent" disabled={save.busy}>
            {t('Save limits')}
          </button>
          <span role="status">{saved}</span>
        </div>
      </form>
      {limits.alerts.length > 0 && (
        <>
          <h3 class="ap-kicker">{t('Alerts sent this month')}</h3>
          <ul class="ap-events">
            {limits.alerts.map((alert) => (
              <li key={alert.threshold}>
                {t('{threshold}% reached: {spent} of {budget}', { threshold: alert.threshold, spent: formatCost(alert.spent), budget: formatCost(alert.monthlyBudget) })}{' '}
                <time class="ap-hint">{formatDate(alert.createdAt, lang)}</time>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

type Personal = SavedSecret & { kind: 'LLM_PROVIDER' | 'DATABASE' };

/**
 * Credentials the whole workspace uses (BYOK per workspace): runs and tests of
 * any member take the workspace key first, then the member's own. The secret
 * is write only; the list shows a masked hint.
 */
export function IntegrationsSection({ i18n, workspaceId, role }: { i18n: AppI18n; workspaceId: string; role: WorkspaceRole }) {
  const { t } = i18n;
  const manage = canManageWorkspace(role);
  const state = useLoad(async () => {
    const [list, catalog] = await Promise.all([api.integrations(workspaceId), manage ? api.providerCatalog() : Promise.resolve({ data: [] as ProviderInfo[] })]);
    return { items: list.data, catalog: catalog.data };
  }, [workspaceId, manage]);
  if (!state.data) return state.error ? <ErrorNote i18n={i18n} error={state.error} retry={() => void state.reload()} /> : <Loading t={t} />;
  const { items, catalog } = state.data;
  const llm = items.filter((item) => item.kind === 'LLM_PROVIDER');
  const databases = items.filter((item) => item.kind === 'DATABASE');
  const remove = manage ? (id: string) => api.deleteIntegration(workspaceId, id).then(state.reload) : undefined;

  return (
    <>
      <h3 class="ap-kicker">{t('Model providers')}</h3>
      {llm.length === 0 ? <p class="ap-none">{t('No workspace keys. Runs use the key of the member who starts them.')}</p> : <SecretList i18n={i18n} items={llm} remove={remove} />}
      <h3 class="ap-kicker">{t('Databases')}</h3>
      {databases.length === 0 ? <p class="ap-none">{t('No workspace databases.')}</p> : <SecretList i18n={i18n} items={databases} remove={remove} />}
      {manage && databases.length > 0 && <ConnectionTestForm i18n={i18n} workspaceId={workspaceId} databases={databases} />}
      {manage ? (
        <>
          <details class="ag-add">
            <summary>{t('Add a provider key')}</summary>
            <AddProvider i18n={i18n} workspaceId={workspaceId} catalog={catalog} onAdded={state.reload} />
          </details>
          <details class="ag-add">
            <summary>{t('Add a database')}</summary>
            <AddDatabase i18n={i18n} workspaceId={workspaceId} onAdded={state.reload} />
          </details>
          <details class="ag-add">
            <summary>{t('Share one of my keys')}</summary>
            <ImportPersonal i18n={i18n} workspaceId={workspaceId} onAdded={state.reload} />
          </details>
          {items.length > 0 && (
            <details class="ag-add">
              <summary>{t('Replace a key')}</summary>
              <ReplaceSecret i18n={i18n} workspaceId={workspaceId} items={items} onSaved={state.reload} />
            </details>
          )}
        </>
      ) : (
        <p class="ap-hint">{t('Owners and admins add and remove workspace keys.')}</p>
      )}
    </>
  );
}

function AddProvider({ i18n, workspaceId, catalog, onAdded }: { i18n: AppI18n; workspaceId: string; catalog: ProviderInfo[]; onAdded: () => Promise<void> }) {
  const { t } = i18n;
  const save = useAction(i18n);
  const [provider, setProvider] = useState('');
  const selected = catalog.find((item) => item.id === provider) ?? catalog[0];
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const values = new FormData(form);
    const text = (name: string) => String(values.get(name) ?? '').trim();
    const added = await save.run(async () => {
      await api.addIntegration(workspaceId, {
        kind: 'LLM_PROVIDER',
        provider: selected?.id ?? '',
        name: text('name') || (selected?.label ?? ''),
        ...(text('apiKey') ? { apiKey: text('apiKey') } : {}),
        ...(text('baseUrl') ? { baseUrl: text('baseUrl') } : {}),
      });
      await onAdded();
    });
    if (added) {
      form.reset();
      setProvider(catalog[0]?.id ?? '');
    }
  };
  return (
    <form class="ap-form" onSubmit={(event) => void submit(event)}>
      <Field t={t} id="wi-provider" label={t('Provider')}>
        <select id="wi-provider" class="select" value={selected?.id} onChange={(event) => setProvider(event.currentTarget.value)}>
          {catalog.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </Field>
      <Field t={t} id="wi-name" label={t('Name (optional)')}>
        <input id="wi-name" name="name" class="input" placeholder={selected?.label} maxLength={100} />
      </Field>
      <Field t={t} id="wi-key" label={t('API key')}>
        <input id="wi-key" name="apiKey" class="input" type="password" autocomplete="off" required={selected?.requiresApiKey} />
      </Field>
      <Field t={t} id="wi-url" label={selected?.requiresBaseUrl ? t('Base URL') : t('Base URL (optional)')}>
        <input id="wi-url" name="baseUrl" class="input" type="url" placeholder={selected?.defaultBaseUrl ?? 'https://'} required={selected?.requiresBaseUrl} />
      </Field>
      {save.error && <ErrorNote i18n={i18n} error={save.error} />}
      <button class="btn btn-accent" disabled={save.busy}>
        {t('Save key')}
      </button>
    </form>
  );
}

function AddDatabase({ i18n, workspaceId, onAdded }: { i18n: AppI18n; workspaceId: string; onAdded: () => Promise<void> }) {
  const { t } = i18n;
  const save = useAction(i18n);
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const values = new FormData(form);
    const added = await save.run(async () => {
      await api.addIntegration(workspaceId, { kind: 'DATABASE', name: String(values.get('name')).trim(), connectionString: String(values.get('url')).trim() });
      await onAdded();
    });
    if (added) form.reset();
  };
  return (
    <form class="ap-form" onSubmit={(event) => void submit(event)}>
      <Field t={t} id="wd-name" label={t('Name')}>
        <input id="wd-name" name="name" class="input" required maxLength={100} />
      </Field>
      <Field t={t} id="wd-url" label={t('Connection string')} hint={t('Private and local addresses are refused.')}>
        <input id="wd-url" name="url" class="input" type="password" autocomplete="off" placeholder="postgresql://" required aria-describedby="wd-url-hint" />
      </Field>
      {save.error && <ErrorNote i18n={i18n} error={save.error} />}
      <button class="btn btn-accent" disabled={save.busy}>
        {t('Save connection')}
      </button>
    </form>
  );
}

function ImportPersonal({ i18n, workspaceId, onAdded }: { i18n: AppI18n; workspaceId: string; onAdded: () => Promise<void> }) {
  const { t } = i18n;
  const mine = useLoad(async () => {
    const [keys, connections] = await Promise.all([api.providers(), api.connections()]);
    return [...keys.data.map((item): Personal => ({ ...item, kind: 'LLM_PROVIDER' })), ...connections.data.map((item): Personal => ({ ...item, kind: 'DATABASE' }))];
  }, []);
  const save = useAction(i18n);
  const [done, setDone] = useState('');
  if (!mine.data) return mine.error ? <ErrorNote i18n={i18n} error={mine.error} retry={() => void mine.reload()} /> : <Loading t={t} />;
  if (mine.data.length === 0) return <p class="ap-none">{t('You have no personal keys or connections. Add them in your settings.')}</p>;
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget as HTMLFormElement);
    const id = String(values.get('secret'));
    const name = String(values.get('name') ?? '').trim();
    setDone('');
    void save.run(async () => {
      const created = await api.importIntegration(workspaceId, id, name || undefined);
      await onAdded();
      setDone(t('{name} is now shared with the workspace.', { name: created.name }));
    });
  };
  return (
    <form class="ap-form" onSubmit={submit}>
      <Field t={t} id="wm-secret" label={t('Personal key or connection')} hint={t('The workspace gets its own copy. Deleting yours later doesn’t remove it.')}>
        <select id="wm-secret" name="secret" class="select" aria-describedby="wm-secret-hint">
          {mine.data.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
              {item.provider ? ` · ${item.provider}` : ''}
              {item.hint ? ` · ${item.hint}` : ''}
            </option>
          ))}
        </select>
      </Field>
      <Field t={t} id="wm-name" label={t('Name in the workspace (optional)')}>
        <input id="wm-name" name="name" class="input" maxLength={100} />
      </Field>
      {save.error && <ErrorNote i18n={i18n} error={save.error} />}
      <div class="ap-save ap-wide">
        <button class="btn btn-accent" disabled={save.busy}>
          {t('Share with the workspace')}
        </button>
        <span role="status">{done}</span>
      </div>
    </form>
  );
}

function ReplaceSecret({ i18n, workspaceId, items, onSaved }: { i18n: AppI18n; workspaceId: string; items: Integration[]; onSaved: () => Promise<void> }) {
  const { t } = i18n;
  const save = useAction(i18n);
  const [id, setId] = useState(items[0]?.id ?? '');
  const [done, setDone] = useState('');
  const target = items.find((item) => item.id === id) ?? items[0];
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const secret = String(new FormData(form).get('secret') ?? '').trim();
    if (!target || !secret) return;
    setDone('');
    const ok = await save.run(async () => {
      await api.updateIntegration(workspaceId, target.id, target.kind === 'DATABASE' ? { connectionString: secret } : { apiKey: secret });
      await onSaved();
    });
    if (ok) {
      form.reset();
      setDone(t('{name} updated.', { name: target.name }));
    }
  };
  return (
    <form class="ap-form" onSubmit={(event) => void submit(event)}>
      <Field t={t} id="wr-target" label={t('Integration')}>
        <select id="wr-target" class="select" value={target?.id} onChange={(event) => setId(event.currentTarget.value)}>
          {items.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </Field>
      <Field t={t} id="wr-secret" label={target?.kind === 'DATABASE' ? t('New connection string') : t('New API key')}>
        <input id="wr-secret" name="secret" class="input" type="password" autocomplete="off" required />
      </Field>
      {save.error && <ErrorNote i18n={i18n} error={save.error} />}
      <div class="ap-save ap-wide">
        <button class="btn btn-accent" disabled={save.busy}>
          {t('Replace')}
        </button>
        <span role="status">{done}</span>
      </div>
    </form>
  );
}
