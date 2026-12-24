import { useRef, useState } from 'preact/hooks';
import type { AppI18n, LangProps } from '../../../i18n/app';
import { LOCALE_KEY, localizePath, type Locale } from '../../../i18n/core';
import { api, type SavedSecret } from '../../../lib/api';
import { refreshSession } from '../../../lib/session';
import { Sessions } from './sessions';
import { ErrorNote, Loading, PageHead, SaveRow, Section, WithWorkspace, useAction, useLoad, type Ready } from './ui';

export function SecretList({
  i18n,
  items,
  remove,
}: {
  i18n: AppI18n;
  items: SavedSecret[];
  /** Without it the list is read only. */
  remove?: (id: string) => Promise<unknown>;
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
            {!remove ? null : confirming === item.id ? (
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

/** Services people connect by pasting a connection string. The last one covers any other database. */
const CONNECTORS = [
  { name: 'Supabase', example: 'postgresql://postgres.…@….pooler.supabase.com:6543/postgres' },
  { name: 'InsForge', example: 'postgresql://' },
  { name: 'Neon', example: 'postgresql://…@….neon.tech/neondb?sslmode=verify-full' },
  { name: 'Prisma Postgres', example: 'postgres://…@db.prisma.io:5432/postgres?sslmode=verify-full' },
  { name: 'Turso', example: 'libsql://….turso.io?authToken=…' },
  { name: '', example: 'postgresql://' },
];

function Connectors({ i18n }: { i18n: AppI18n }) {
  const { t } = i18n;
  const { data, error, reload } = useLoad(api.connections, []);
  const save = useAction(i18n);
  const [index, setIndex] = useState(0);
  const url = useRef<HTMLInputElement>(null);
  if (!data) {
    return error ? <ErrorNote i18n={i18n} error={error} retry={() => void reload()} /> : <Loading t={t} />;
  }
  const connector = CONNECTORS[index]!;
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const values = new FormData(form);
    const added = await save.run(async () => {
      await api.addConnection(String(values.get('name')).trim() || connector.name, String(values.get('url')).trim());
      await reload();
    });
    if (added) form.reset();
  };
  return (
    <>
      <SecretList i18n={i18n} items={data.data} remove={(id) => api.deleteConnection(id).then(reload)} />
      <form class="ap-form" onSubmit={(event) => void submit(event)}>
        <fieldset class="ap-choices">
          <legend class="label">{t('Connector')}</legend>
          {CONNECTORS.map((item, position) => (
            <button
              key={item.name}
              type="button"
              aria-pressed={position === index}
              onClick={() => {
                setIndex(position);
                url.current?.focus();
              }}
            >
              {item.name || t('Other database')}
            </button>
          ))}
        </fieldset>
        <div class="field">
          <label class="label" for="cs-name">{connector.name ? t('Name (optional)') : t('Name')}</label>
          <input id="cs-name" name="name" class="input" required={!connector.name} placeholder={connector.name} maxLength={80} />
        </div>
        <div class="field">
          <label class="label" for="cs-url">{t('Connection string')}</label>
          <input
            ref={url}
            id="cs-url"
            name="url"
            class="input"
            type="password"
            autocomplete="off"
            placeholder={connector.example}
            aria-describedby={connector.name ? 'cs-hint' : undefined}
            required
          />
          {connector.name && (
            <p class="ap-hint" id="cs-hint">{t('Copy it from your project in {name}.', { name: connector.name })}</p>
          )}
        </div>
        {save.error && <ErrorNote i18n={i18n} error={save.error} />}
        <button class="btn btn-accent" disabled={save.busy}>{t('Save connection')}</button>
      </form>
    </>
  );
}

function Profile({ i18n, session: { user } }: Ready) {
  const { t } = i18n;
  const resend = useAction(i18n);
  const save = useAction(i18n);
  const [sent, setSent] = useState(false);
  const [saved, setSaved] = useState(false);
  const editable = user.name !== undefined;
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget as HTMLFormElement).get('name')).trim();
    if (await save.run(() => api.updateMe(name))) {
      setSaved(true);
      refreshSession();
    }
  };
  return (
    <>
      <form class="ap-form" onSubmit={(event) => void submit(event)} onInput={() => setSaved(false)}>
        <div class="field">
          <label class="label" for="me-name">{t('Name')}</label>
          <input id="me-name" name="name" class="input" autocomplete="name" maxLength={100} defaultValue={user.name ?? ''} disabled={!editable} />
        </div>
        <div class="field">
          <label class="label" for="me-email">{t('Email')}</label>
          <input id="me-email" class="input" type="email" value={user.email} readOnly />
        </div>
        {save.error && <ErrorNote i18n={i18n} error={save.error} />}
        <SaveRow t={t} busy={save.busy} editable={editable} saved={saved ? t('Name saved.') : ''} label={t('Save name')} />
      </form>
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
    </>
  );
}

function Password({ i18n, session: { user } }: Ready) {
  const { t } = i18n;
  const save = useAction(i18n);
  const reset = useAction(i18n);
  const [notice, setNotice] = useState('');
  const editable = user.name !== undefined;
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const values = new FormData(form);
    setNotice('');
    if (await save.run(() => api.changePassword(String(values.get('current')), String(values.get('next'))))) {
      form.reset();
      setNotice(t('Password changed. Your other sessions were closed.'));
    }
  };
  return (
    <>
      <form class="ap-form" onSubmit={(event) => void submit(event)}>
        {/* Lets password managers know which account this is. */}
        <input type="text" autocomplete="username" value={user.email} readOnly hidden />
        <div class="field">
          <label class="label" for="pw-current">{t('Current password')}</label>
          <input id="pw-current" name="current" class="input" type="password" autocomplete="current-password" required disabled={!editable} />
        </div>
        <div class="field">
          <label class="label" for="pw-next">{t('New password')}</label>
          <input id="pw-next" name="next" class="input" type="password" autocomplete="new-password" minLength={8} aria-describedby="pw-hint" required disabled={!editable} />
          <p class="ap-hint" id="pw-hint">{t('Use at least 8 characters.')}</p>
        </div>
        {save.error && <ErrorNote i18n={i18n} error={save.error} />}
        <SaveRow t={t} busy={save.busy} editable={editable} saved={notice} label={t('Change password')} />
      </form>
      {user.email && (
        <p class="ap-hint">
          {t('Signed up with GitHub or Google, or forgot it?')}{' '}
          <button
            type="button"
            class="ap-link"
            disabled={reset.busy}
            onClick={() => {
              setNotice('');
              void reset.run(() => api.forgotPassword(user.email!)).then((ok) => ok && setNotice(t('We sent a link to {email}.', { email: user.email! })));
            }}
          >
            {t('Email me a link to set one')}
          </button>
        </p>
      )}
      {reset.error && <ErrorNote i18n={i18n} error={reset.error} />}
    </>
  );
}

const LANGUAGES: { locale: Locale; label: string }[] = [
  { locale: 'en', label: 'English' },
  { locale: 'es', label: 'Español' },
];

function Language({ i18n: { lang } }: { i18n: AppI18n }) {
  return (
    <ul class="ap-choices">
      {LANGUAGES.map(({ locale, label }) => (
        <li key={locale}>
          <a
            href={localizePath('/user/settings#language', locale)}
            lang={locale}
            hreflang={locale}
            aria-current={locale === lang ? 'true' : undefined}
            onClick={() => localStorage.setItem(LOCALE_KEY, locale)}
          >
            {label}
          </a>
        </li>
      ))}
    </ul>
  );
}

function UserSettings(ready: Ready) {
  const { i18n } = ready;
  const { t, l } = i18n;
  return (
    <>
      <PageHead title={t('Your settings')} />
      <Section id="profile" title={t('Profile')} text={t('How you appear in the app.')}>
        <Profile {...ready} />
      </Section>
      <Section id="password" title={t('Password')}>
        <Password {...ready} />
      </Section>
      <Section id="sessions" title={t('Active sessions')} text={t('Devices signed in to your account.')}>
        <Sessions i18n={i18n} />
      </Section>
      <Section id="language" title={t('Language')}>
        <Language i18n={i18n} />
      </Section>
      <Section id="providers" title={t('AI providers')} text={t('Keys are encrypted and only your runs use them.')}>
        <Providers i18n={i18n} />
      </Section>
      <Section id="connectors" title={t('Connectors')} text={t('Stored encrypted. Only a masked hint is ever shown.')}>
        <Connectors i18n={i18n} />
      </Section>
      <Section id="plan" title={t('Plan')}>
        <p>{t('You don’t have a paid plan. Plans can’t be bought yet.')}</p>
        <a href={l('/product/pricing')} class="btn btn-ghost">{t('See plans')}</a>
      </Section>
      <Section id="billing" title={t('Billing')}>
        <p>{t('There are no charges, invoices or payment methods on your account.')}</p>
      </Section>
    </>
  );
}

export default function UserSettingsView({ lang }: LangProps) {
  return <WithWorkspace lang={lang}>{(ready) => <UserSettings {...ready} />}</WithWorkspace>;
}
