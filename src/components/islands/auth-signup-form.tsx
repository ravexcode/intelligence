import { useState } from 'preact/hooks';
import { appI18n, type LangProps } from '../../i18n/app';
import { api, errorMessage } from '../../lib/api';
import { goToApp } from '../../lib/session';
import { AuthProviders } from './auth-providers';
import {
  AuthAlert,
  AuthHead,
  EmailField,
  PasswordField,
  SubmitButton,
  emailError,
  newPasswordError,
} from './auth-ui';

export default function AuthSignupForm({ lang }: LangProps) {
  const { t, l } = appI18n(lang);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // Same default as sign-in; unchecked, the session ends with the browser (shared computers).
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<{ email?: string | undefined; password?: string | undefined }>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: Event) {
    event.preventDefault();
    const next = { email: emailError(email, t), password: newPasswordError(password, t) };
    setErrors(next);
    setFormError('');
    if (next.email || next.password) {
      document.getElementById(next.email ? 'su-email' : 'su-password')?.focus();
      return;
    }

    setBusy(true);
    try {
      await api.register(email.trim(), password);
      await api.login(email.trim(), password, remember);
      goToApp();
    } catch (error) {
      setFormError(errorMessage(error, t));
      setBusy(false);
    }
  }

  return (
    <div class="af">
      <AuthHead title={t('Create your account')}>
        {t('Already have an account?')}{' '}
        <a class="af-link" href={l('/auth/signin')}>
          {t('Sign in')}
        </a>
      </AuthHead>

      <AuthProviders t={t} />
      {formError && <AuthAlert tone="error">{formError}</AuthAlert>}

      <form class="af-form" method="post" noValidate onSubmit={submit}>
        <EmailField id="su-email" label={t('Email')} error={errors.email} onValue={setEmail} />
        <PasswordField
          id="su-password"
          label={t('Password')}
          value={password}
          error={errors.password}
          onValue={setPassword}
          isNew
          t={t}
        />
        <div class="af-row">
          <label class="checkbox">
            <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.currentTarget.checked)} />
            <span>{t('Keep me signed in')}</span>
          </label>
        </div>
        <SubmitButton busy={busy}>{busy ? t('Creating account…') : t('Create account')}</SubmitButton>
      </form>

      <p class="af-hint">
        {t('By creating an account you accept the')}{' '}
        <a class="af-link" href={l('/legal/terms')}>
          {t('Terms')}
        </a>{' '}
        {t('and the')}{' '}
        <a class="af-link" href={l('/legal/privacy')}>
          {t('Privacy Policy')}
        </a>
        .
      </p>
    </div>
  );
}
