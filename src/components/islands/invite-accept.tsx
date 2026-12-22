import { useEffect, useState } from 'preact/hooks';
import { LoaderCircle } from 'lucide-preact';
import { appI18n, type LangProps } from '../../i18n/app';
import { api, errorMessage, getAccessToken, refreshAccessToken, type ApiError, type MyInvitation, type User, type Workspace } from '../../lib/api';
import { dropInvitation, keepInvitation, pendingInvitation, selectWorkspace, switchAccount } from '../../lib/session';
import { ROLE_LABELS } from './app/members';
import { AuthAlert, AuthHead } from './auth-ui';

type View =
  | { kind: 'checking' }
  | { kind: 'offline'; error: unknown }
  | { kind: 'anonymous' }
  | { kind: 'signed'; user: User }
  | { kind: 'joined'; workspace: Workspace };

/**
 * `/invite?token=…` from the invitation email. The token leaves the address
 * bar at once and waits in this tab while the person signs in or creates the
 * account; accepting needs a session whose email matches the invitation.
 */
export default function InviteAccept({ lang }: LangProps) {
  const i18n = appI18n(lang);
  const { t, l } = i18n;
  const [view, setView] = useState<View>({ kind: 'checking' });
  const [token, setToken] = useState<string | null>(null);

  const check = async () => {
    setView({ kind: 'checking' });
    try {
      if (!getAccessToken() && (await refreshAccessToken()) !== 'ok') {
        setView({ kind: 'anonymous' });
        return;
      }
      const { user } = await api.me();
      setView({ kind: 'signed', user });
    } catch (error) {
      setView({ kind: 'offline', error });
    }
  };

  useEffect(() => {
    const fromLink = new URLSearchParams(window.location.search).get('token');
    if (fromLink) {
      keepInvitation(fromLink);
      window.history.replaceState(null, '', window.location.pathname);
    }
    setToken(fromLink ?? pendingInvitation());
    void check();
  }, []);

  const next = new URLSearchParams({ next: l('/invite') });

  if (view.kind === 'checking') {
    return (
      <div class="af" role="status">
        <LoaderCircle size={26} class="af-spin" />
        <AuthHead title={t('Opening your invitation…')} />
      </div>
    );
  }
  if (view.kind === 'offline') {
    return (
      <div class="af">
        <AuthHead title={t('Invitation')} />
        <AuthAlert tone="error">{errorMessage(view.error, t)}</AuthAlert>
        <button type="button" class="btn btn-accent af-submit" onClick={() => void check()}>
          {t('Try again')}
        </button>
      </div>
    );
  }
  if (view.kind === 'anonymous') {
    return (
      <div class="af">
        <AuthHead title={token ? t('You’re invited to a workspace') : t('Invitation')}>
          {token
            ? t('Sign in with the email the invitation was sent to. You’ll come back here to accept it.')
            : t('Sign in to see the invitations sent to your email.')}
        </AuthHead>
        <a class="btn btn-accent af-submit" href={`${l('/auth/signin')}?${next}`}>
          {t('Sign in to accept')}
        </a>
        <p class="af-sub">
          {t('No account yet?')}{' '}
          <a class="af-link" href={`${l('/auth/signup')}?${next}`}>
            {t('Create one with the invited email')}
          </a>
        </p>
      </div>
    );
  }
  if (view.kind === 'joined') {
    return (
      <div class="af">
        <AuthHead title={t('You joined {name}', { name: view.workspace.name })}>
          {t('Your role is {role}.', { role: t(ROLE_LABELS[view.workspace.role]).toLowerCase() })}
        </AuthHead>
        <button type="button" class="btn btn-accent af-submit" onClick={() => selectWorkspace(view.workspace.id)}>
          {t('Open {name}', { name: view.workspace.name })}
        </button>
      </div>
    );
  }
  return token ? (
    <AcceptToken
      i18n={i18n}
      user={view.user}
      token={token}
      onJoined={(workspace) => setView({ kind: 'joined', workspace })}
      onGone={() => setToken(null)}
    />
  ) : (
    <MyInvitations i18n={i18n} user={view.user} onJoined={(workspace) => setView({ kind: 'joined', workspace })} />
  );
}

type Props = { i18n: ReturnType<typeof appI18n>; user: User; onJoined: (workspace: Workspace) => void };

function AcceptToken({ i18n, user, token, onJoined, onGone }: Props & { token: string; onGone: () => void }) {
  const { t, l } = i18n;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError>();
  // Kept apart from `error`: a failed sign-out must not hide the switch button.
  const [switchError, setSwitchError] = useState<unknown>();
  const mismatch = error?.code === 'INVITATION_EMAIL_MISMATCH';
  const invalid = error?.code === 'INVALID_INVITATION' || error?.code === 'VALIDATION_ERROR';

  const switchTo = async () => {
    setSwitchError(undefined);
    try {
      await switchAccount();
    } catch (cause) {
      setSwitchError(cause);
    }
  };

  const accept = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const workspace = await api.acceptInvitation({ token });
      dropInvitation();
      onJoined(workspace);
    } catch (cause) {
      const apiError = cause as ApiError;
      // A used or expired link never works again; a wrong account can still switch.
      if (apiError.code === 'INVALID_INVITATION' || apiError.code === 'VALIDATION_ERROR') dropInvitation();
      setError(apiError);
      setBusy(false);
    }
  };

  return (
    <div class="af">
      <AuthHead title={t('You’re invited to a workspace')}>
        {t('Signed in as {email}.', { email: user.email ?? '' })}
      </AuthHead>
      {error && (
        <AuthAlert tone="error">
          {invalid ? t('This invitation is invalid, expired or already used. Ask for a new one.') : errorMessage(error, t)}
        </AuthAlert>
      )}
      {switchError !== undefined && <AuthAlert tone="error">{errorMessage(switchError, t)}</AuthAlert>}
      {mismatch ? (
        <button type="button" class="btn btn-accent af-submit" onClick={() => void switchTo()}>
          {t('Sign in with another account')}
        </button>
      ) : invalid ? (
        <>
          <button type="button" class="btn btn-ghost af-submit" onClick={onGone}>
            {t('See my invitations')}
          </button>
          <a class="af-link" href={l('/dashboard')}>
            {t('Open dashboard')}
          </a>
        </>
      ) : (
        <button type="button" class="btn btn-accent af-submit" disabled={busy} onClick={() => void accept()}>
          {busy ? t('Accepting…') : t('Accept invitation')}
        </button>
      )}
    </div>
  );
}

function MyInvitations({ i18n, user, onJoined }: Props) {
  const { t, l, lang } = i18n;
  const [items, setItems] = useState<MyInvitation[]>();
  const [loadError, setLoadError] = useState<unknown>();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    setLoadError(undefined);
    api.myInvitations().then(({ data }) => setItems(data), setLoadError);
  };
  useEffect(load, []);

  const accept = async (invitation: MyInvitation) => {
    setBusy(invitation.id);
    setError('');
    try {
      onJoined(await api.acceptInvitation({ invitationId: invitation.id }));
    } catch (cause) {
      setError(errorMessage(cause, t));
      setBusy('');
      load();
    }
  };

  return (
    <div class="af">
      <AuthHead title={t('Your invitations')}>{t('Signed in as {email}.', { email: user.email ?? '' })}</AuthHead>
      {loadError !== undefined && (
        <>
          <AuthAlert tone="error">{errorMessage(loadError, t)}</AuthAlert>
          <button type="button" class="btn btn-ghost af-submit" onClick={load}>
            {t('Try again')}
          </button>
        </>
      )}
      {error && <AuthAlert tone="error">{error}</AuthAlert>}
      {!items && loadError === undefined && (
        <p class="af-sub" role="status">
          {t('Loading…')}
        </p>
      )}
      {items?.length === 0 && (
        <p class="af-sub">
          {user.emailVerified === false
            ? t('Verify your email to see the invitations sent to it.')
            : t('No pending invitations for this email.')}
        </p>
      )}
      {items && items.length > 0 && (
        <ul class="iv-list">
          {items.map((item) => (
            <li key={item.id}>
              <div>
                <strong>{item.workspace.name}</strong>
                <span class="af-hint">
                  {t('As {role} · expires {date}', {
                    role: t(ROLE_LABELS[item.role]).toLowerCase(),
                    date: new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(item.expiresAt)),
                  })}
                </span>
              </div>
              <button type="button" class="btn btn-accent btn-sm" disabled={busy !== ''} onClick={() => void accept(item)}>
                {busy === item.id ? t('Accepting…') : t('Accept')}
              </button>
            </li>
          ))}
        </ul>
      )}
      <a class="af-link" href={l('/dashboard')}>
        {t('Open dashboard')}
      </a>
    </div>
  );
}
