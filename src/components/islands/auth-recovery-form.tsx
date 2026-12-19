import { useState } from 'preact/hooks';
import { appI18n, type LangProps } from '../../i18n/app';
import { api, errorMessage } from '../../lib/api';
import { AuthAlert, AuthHead, EmailField, SubmitButton, emailError } from './auth-ui';

export default function AuthRecoveryForm({ lang }: LangProps) {
  const { t, l } = appI18n(lang);
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const [formError, setFormError] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: Event) {
    event.preventDefault();
    const invalid = emailError(email, t);
    setFieldError(invalid);
    setFormError('');
    if (invalid) {
      document.getElementById('re-email')?.focus();
      return;
    }
    setBusy(true);
    try {
      await api.forgotPassword(email.trim());
      setSentTo(email.trim());
    } catch (error) {
      setFormError(errorMessage(error, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div class="af">
      <AuthHead title={t('Reset your password')}>
        {t('We’ll email you a link to choose a new one.')}
      </AuthHead>
      {formError && <AuthAlert tone="error">{formError}</AuthAlert>}
      {sentTo && (
        <AuthAlert tone="ok">
          {t('If {email} has an account, the link is on its way. Check your spam folder too.', { email: sentTo })}
        </AuthAlert>
      )}
      <form class="af-form" method="post" noValidate onSubmit={submit}>
        <EmailField id="re-email" label={t('Email')} error={fieldError} onValue={setEmail} />
        <SubmitButton busy={busy}>{sentTo ? t('Send it again') : t('Send link')}</SubmitButton>
      </form>
      <p class="af-sub">
        <a class="af-link" href={l('/auth/signin')}>
          {t('Back to sign in')}
        </a>
      </p>
    </div>
  );
}
