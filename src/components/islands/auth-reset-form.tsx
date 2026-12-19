import { useEffect, useState } from 'preact/hooks';
import { appI18n, type LangProps } from '../../i18n/app';
import { api, errorMessage } from '../../lib/api';
import { AuthAlert, AuthHead, PasswordField, SubmitButton, newPasswordError } from './auth-ui';

/** Opened from the password email: /reset-password?token=… */
export default function AuthResetForm({ lang }: LangProps) {
  const { t, l } = appI18n(lang);
  const [token, setToken] = useState<string | null>();
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const [formError, setFormError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => setToken(new URLSearchParams(window.location.search).get('token')), []);

  async function submit(event: Event) {
    event.preventDefault();
    const invalid = newPasswordError(password, t);
    setFieldError(invalid);
    setFormError('');
    if (invalid || !token) {
      document.getElementById('rs-password')?.focus();
      return;
    }
    setBusy(true);
    try {
      await api.resetPassword(token, password);
      setDone(true);
    } catch (error) {
      setFormError(errorMessage(error, t));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div class="af">
        <AuthHead title={t('Password changed')}>{t('Use your new password to sign in.')}</AuthHead>
        <a class="btn btn-accent af-submit" href={l('/auth/signin')}>
          {t('Sign in')}
        </a>
      </div>
    );
  }

  return (
    <div class="af">
      <AuthHead title={t('Choose a new password')} />
      {token === null && (
        <AuthAlert tone="error">{t('This link is invalid, expired or already used.')}</AuthAlert>
      )}
      {formError && <AuthAlert tone="error">{formError}</AuthAlert>}
      {token !== null && (
        <form class="af-form" method="post" noValidate onSubmit={submit}>
          <PasswordField
            id="rs-password"
            label={t('New password')}
            value={password}
            error={fieldError}
            onValue={setPassword}
            isNew
            t={t}
          />
          <SubmitButton busy={busy}>{t('Save password')}</SubmitButton>
        </form>
      )}
      <p class="af-sub">
        <a class="af-link" href={l('/auth/recovery')}>
          {t('Request another link')}
        </a>
      </p>
    </div>
  );
}
