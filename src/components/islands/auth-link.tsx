import { useEffect, useState } from 'preact/hooks';
import { LoaderCircle } from 'lucide-preact';
import { appI18n, type LangProps } from '../../i18n/app';
import { api, errorMessage, setAccessToken } from '../../lib/api';
import { goToApp } from '../../lib/session';
import { AuthAlert, AuthHead } from './auth-ui';

type Kind = 'oauth' | 'magic-link' | 'verify-email';

/**
 * Finishes a sign-in that started elsewhere: the OAuth callback (JWT in the URL
 * fragment, so it never reaches a server log) or a link sent by email.
 */
export default function AuthLink({ lang, kind }: LangProps & { kind: Kind }) {
  const { t, l } = appI18n(lang);
  const [state, setState] = useState<'busy' | 'verified' | 'failed'>('busy');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const source = kind === 'oauth' ? window.location.hash.slice(1) : window.location.search;
    const token = new URLSearchParams(source).get('token');
    // Drop the token from the address bar and history.
    window.history.replaceState(null, '', window.location.pathname);

    const fail = (text: string) => {
      setMessage(text);
      setState('failed');
    };
    if (!token) {
      fail(
        kind === 'oauth'
          ? t('The sign-in didn’t finish. Try again.')
          : t('This link is invalid, expired or already used.'),
      );
      return;
    }
    if (kind === 'oauth') {
      setAccessToken(token);
      goToApp();
      return;
    }
    const finish =
      kind === 'magic-link'
        ? api.magicLink(token).then(({ accessToken }) => {
            setAccessToken(accessToken);
            goToApp();
          })
        : api.verifyEmail(token).then(() => setState('verified'));
    finish.catch((error: unknown) => fail(errorMessage(error, t)));
  }, []);

  if (state === 'failed') {
    return (
      <div class="af">
        <AuthHead title={kind === 'verify-email' ? t('Email not verified') : t('Sign-in failed')} />
        <AuthAlert tone="error">{message}</AuthAlert>
        <a class="btn btn-accent af-submit" href={l(kind === 'verify-email' ? '/user/settings' : '/auth/signin')}>
          {kind === 'verify-email' ? t('Send another link') : t('Back to sign in')}
        </a>
      </div>
    );
  }
  if (state === 'verified') {
    return (
      <div class="af">
        <AuthHead title={t('Email verified')} />
        <a class="btn btn-accent af-submit" href={l('/dashboard')}>
          {t('Open dashboard')}
        </a>
      </div>
    );
  }
  return (
    <div class="af" role="status">
      <LoaderCircle size={26} class="af-spin" />
      <AuthHead title={kind === 'verify-email' ? t('Verifying your email…') : t('Signing you in…')} />
    </div>
  );
}
