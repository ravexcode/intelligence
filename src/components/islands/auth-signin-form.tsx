import { useState } from 'preact/hooks';
import { appI18n, type LangProps } from '../../i18n/app';
import { api, errorMessage, setAccessToken } from '../../lib/api';
import { goToApp } from '../../lib/session';
import { AuthProviders } from './auth-providers';
import { AuthAlert, AuthHead, EmailField, PasswordField, SubmitButton, emailError } from './auth-ui';

export default function AuthSigninForm({ lang }: LangProps) {
  const { t, l } = appI18n(lang);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<{ email?: string | undefined; password?: string | undefined }>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: Event) {
    event.preventDefault();
    const next = {
      email: emailError(email, t),
      password: password ? undefined : t('Enter your password.'),
    };
    setErrors(next);
    setFormError('');
    if (next.email || next.password) {
      document.getElementById(next.email ? 'si-email' : 'si-password')?.focus();
      return;
    }

    setBusy(true);
    try {
      const { accessToken } = await api.login(email.trim(), password);
      setAccessToken(accessToken, remember);
      goToApp();
    } catch (error) {
      setFormError(errorMessage(error, t));
      setBusy(false);
    }
  }

  return (
    <div class="af">
      <AuthHead title={t('Sign in')}>
        {t('New to Intelligence?')}{' '}
        <a class="af-link" href={l('/auth/signup')}>
          {t('Create an account')}
        </a>
      </AuthHead>

      <AuthProviders t={t} />
      {formError && <AuthAlert tone="error">{formError}</AuthAlert>}

      <form class="af-form" method="post" noValidate onSubmit={submit}>
        <EmailField id="si-email" label={t('Email')} error={errors.email} onValue={setEmail} />
        <PasswordField
          id="si-password"
          label={t('Password')}
          value={password}
          error={errors.password}
          onValue={setPassword}
          t={t}
        />
        <div class="af-row">
          <label class="checkbox">
            <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.currentTarget.checked)} />
            <span>{t('Keep me signed in')}</span>
          </label>
          <a class="af-link" href={l('/auth/recovery')}>
            {t('Forgot your password?')}
          </a>
        </div>
        <SubmitButton busy={busy}>{busy ? t('Signing in…') : t('Sign in')}</SubmitButton>
      </form>
    </div>
  );
}
