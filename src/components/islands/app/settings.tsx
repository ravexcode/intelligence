import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { AppI18n, LangProps } from '../../../i18n/app';
import { api, type SavedSecret } from '../../../lib/api';
import { signOut } from '../../../lib/session';
import { ROLE_LABELS } from './members';
import { ErrorNote, Loading, NewWorkspaceForm, PageHead, WithWorkspace, useAction, useLoad, type Ready } from './ui';

function Section({ id, title, text, children }: { id: string; title: string; text?: string; children: ComponentChildren }) {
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

function SecretList({
  i18n,
  items,
  remove,
}: {
  i18n: AppI18n;
  items: SavedSecret[];
  remove: (id: string) => Promise<unknown>;
}) {
  const { t } = i18n;
  const [confirming, setConfirming] = useState('');
  const { busy, error, run } = useAction(i18n);
  return (
    <>
      <ul class="ap-secrets">
        {items.map((item) => (
          <li key={item.id}>
            <span>
              <strong>{item.name}</strong>
              {item.provider && <small>{item.provider}</small>}
              {item.hint && <code>{item.hint}</code>}
            </span>
            {confirming === item.id ? (
              <span class="ap-confirm">
                <button type="button" class="btn btn-accent btn-sm" disabled={busy} onClick={() => void run(() => remove(item.id))}>
                  {t('Delete {name}', { name: item.name })}
                </button>
                <button type="button" class="btn btn-quiet btn-sm" onClick={() => setConfirming('')}>
                  {t('Keep it')}
                </button>
              </span>
            ) : (
              <button
                type="button"
                class="btn btn-quiet btn-sm"
                aria-label={t('Delete {name}', { name: item.name })}
                onClick={() => setConfirming(item.id)}
              >
                {t('Delete')}
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && <ErrorNote i18n={i18n} error={error} />}
    </>
  );
}

function Providers({ i18n }: { i18n: AppI18n }) {
  const { t } = i18n;
  const { data, error, reload } = useLoad(async () => {
    const [catalog, saved] = await Promise.all([api.providerCatalog(), api.providers()]);
    return { catalog: catalog.data, saved: saved.data };
  }, []);
  const save = useAction(i18n);
  const [provider, setProvider] = useState('');
  if (!data) {
    return error ? <ErrorNote i18n={i18n} error={error} retry={() => void reload()} /> : <Loading t={t} />;
  }
  const selected = data.catalog.find((item) => item.id === provider) ?? data.catalog[0];

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const values = new FormData(form);
    const text = (name: string) => String(values.get(name) ?? '').trim();
    const added = await save.run(async () => {
      await api.addProvider({
        provider: selected?.id ?? '',
        name: text('name') || (selected?.label ?? ''),
        ...(text('apiKey') ? { apiKey: text('apiKey') } : {}),
        ...(text('baseUrl') ? { baseUrl: text('baseUrl') } : {}),
      });
      await reload();
    });
    // reset() moves the select back to its first option, so the state follows it.
    if (added) {
      form.reset();
      setProvider(data.catalog[0]?.id ?? '');
    }
  };

  return (
    <>
      <SecretList i18n={i18n} items={data.saved} remove={(id) => api.deleteProvider(id).then(reload)} />
      <form class="ap-form" onSubmit={(event) => void submit(event)}>
        <div class="field">
          <label class="label" for="pv-provider">{t('Provider')}</label>
          <select id="pv-provider" class="select" value={selected?.id} onChange={(event) => setProvider(event.currentTarget.value)}>
            {data.catalog.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </div>
        <div class="field">
          <label class="label" for="pv-name">{t('Name (optional)')}</label>
          <input id="pv-name" name="name" class="input" placeholder={selected?.label} maxLength={80} />
        </div>
        <div class="field">
          <label class="label" for="pv-key">{t('API key')}</label>
          <input id="pv-key" name="apiKey" class="input" type="password" autocomplete="off" required={selected?.requiresApiKey} />
        </div>
        <div class="field">
          <label class="label" for="pv-url">{selected?.requiresBaseUrl ? t('Base URL') : t('Base URL (optional)')}</label>
          <input id="pv-url" name="baseUrl" class="input" type="url" placeholder={selected?.defaultBaseUrl ?? 'https://'} required={selected?.requiresBaseUrl} />
        </div>
        {save.error && <ErrorNote i18n={i18n} error={save.error} />}
        <button class="btn btn-accent" disabled={save.busy}>{t('Save key')}</button>
      </form>
    </>
  );
}

function Connections({ i18n }: { i18n: AppI18n }) {
  const { t } = i18n;
  const { data, error, reload } = useLoad(api.connections, []);
  const save = useAction(i18n);
  if (!data) {
    return error ? <ErrorNote i18n={i18n} error={error} retry={() => void reload()} /> : <Loading t={t} />;
  }
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const values = new FormData(form);
    const added = await save.run(async () => {
      await api.addConnection(String(values.get('name')).trim(), String(values.get('url')).trim());
      await reload();
    });
    if (added) form.reset();
  };
  return (
    <>
      <SecretList i18n={i18n} items={data.data} remove={(id) => api.deleteConnection(id).then(reload)} />
      <form class="ap-form" onSubmit={(event) => void submit(event)}>
        <div class="field">
          <label class="label" for="cs-name">{t('Name')}</label>
          <input id="cs-name" name="name" class="input" required maxLength={80} />
        </div>
        <div class="field">
          <label class="label" for="cs-url">{t('Connection string')}</label>
          <input id="cs-url" name="url" class="input" type="password" autocomplete="off" placeholder="postgresql://" required />
        </div>
        {save.error && <ErrorNote i18n={i18n} error={save.error} />}
        <button class="btn btn-accent" disabled={save.busy}>{t('Save connection')}</button>
      </form>
    </>
  );
}

function Settings({ i18n, workspace, session }: Ready) {
  const { t } = i18n;
  const resend = useAction(i18n);
  const [sent, setSent] = useState(false);
  const { user } = session;
  return (
    <>
      <PageHead title={t('Settings')} />
      <Section id="account" title={t('Account')}>
        <p>{user.email}</p>
        {user.emailVerified === false && (
          <p class="ap-row">
            {sent ? t('Verification email sent.') : t('Your email isn’t verified.')}
            {!sent && (
              <button
                type="button"
                class="btn btn-ghost btn-sm"
                disabled={resend.busy}
                onClick={() => void resend.run(api.resendVerification).then(setSent)}
              >
                {t('Send verification email')}
              </button>
            )}
          </p>
        )}
        {resend.error && <ErrorNote i18n={i18n} error={resend.error} />}
        <button type="button" class="btn btn-ghost" onClick={signOut}>{t('Sign out')}</button>
      </Section>
      <Section id="providers" title={t('Model providers')} text={t('Keys are encrypted and only your runs use them.')}>
        <Providers i18n={i18n} />
      </Section>
      <Section id="connections" title={t('Database connections')} text={t('Stored encrypted. Only a masked hint is ever shown.')}>
        <Connections i18n={i18n} />
      </Section>
      <Section
        id="workspace"
        title={t('New workspace')}
        text={t('You’re in {name} as {role}.', { name: workspace.name, role: t(ROLE_LABELS[workspace.role]).toLowerCase() })}
      >
        <NewWorkspaceForm i18n={i18n} />
      </Section>
    </>
  );
}

export default function SettingsView({ lang }: LangProps) {
  return <WithWorkspace lang={lang}>{(ready) => <Settings {...ready} />}</WithWorkspace>;
}
