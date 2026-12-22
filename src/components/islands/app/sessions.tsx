import { useState } from 'preact/hooks';
import { MonitorSmartphone } from 'lucide-preact';
import type { AppI18n } from '../../../i18n/app';
import { api, type ApiError, type SessionInfo } from '../../../lib/api';
import { signedOutHere, signOut } from '../../../lib/session';
import { describeUserAgent } from '../../../lib/user-agent';
import { ErrorNote, Loading, formatDate, useAction, useLoad } from './ui';

/** Current session first, then the most recently used. */
export function sortSessions(items: SessionInfo[]): SessionInfo[] {
  return [...items].sort((a, b) => Number(b.current) - Number(a.current) || Date.parse(b.lastUsedAt) - Date.parse(a.lastUsedAt));
}

/**
 * Devices signed in to this account. Only what the server confirms is shown:
 * a failed list is an error, never "no sessions", and a row only goes away
 * after the server revoked it.
 */
export function Sessions({ i18n }: { i18n: AppI18n }) {
  const { t, lang } = i18n;
  const { data, error, reload } = useLoad(api.sessions, []);
  const [removed, setRemoved] = useState<string[]>([]);
  const [confirming, setConfirming] = useState('');
  const [announce, setAnnounce] = useState('');
  const action = useAction(i18n);

  if (!data) {
    if (error === undefined) return <Loading t={t} />;
    // Backends without session routes answer 404: keep the plain sign-out.
    if ((error as ApiError).status === 404) {
      return (
        <>
          <p class="ap-hint">{t('This server can’t list sessions yet. You can still sign out of this browser.')}</p>
          <button type="button" class="btn btn-ghost" disabled={action.busy} onClick={() => void action.run(signOut)}>
            {t('Sign out')}
          </button>
          {action.error && <ErrorNote i18n={i18n} error={action.error} />}
        </>
      );
    }
    return <ErrorNote i18n={i18n} error={t('Couldn’t load this section.')} retry={() => void reload()} />;
  }

  const sessions = sortSessions(data.data.filter((item) => !removed.includes(item.id)));
  const others = sessions.filter((item) => !item.current);

  const revoke = async (item: SessionInfo) => {
    setAnnounce('');
    const done = await action.run(() => api.revokeSession(item.id));
    setConfirming('');
    if (!done) return;
    if (item.current) return signedOutHere();
    setRemoved((list) => [...list, item.id]);
    setAnnounce(t('Session revoked'));
  };

  const revokeAll = async () => {
    setAnnounce('');
    if (await action.run(api.revokeAllSessions)) signedOutHere();
    else setConfirming('');
  };

  return (
    <>
      <ul class="ap-secrets ap-sessions">
        {sessions.map((item) => {
          const device = describeUserAgent(item.userAgent) ?? t('Unknown device');
          return (
            <li key={item.id}>
              <span>
                <MonitorSmartphone size={18} aria-hidden="true" />
                <strong>{device}</strong>
                {item.current && <span class="ap-pill accent">{t('This device')}</span>}
                <small>{t('Last active {date}', { date: formatDate(item.lastUsedAt, lang) })}</small>
              </span>
              {item.current ? (
                <button type="button" class="btn btn-quiet btn-sm" disabled={action.busy} onClick={() => void action.run(signOut)}>
                  {t('Sign out')}
                </button>
              ) : confirming === item.id ? (
                <span class="ap-confirm" role="group" aria-label={t('Sign out this device?')}>
                  <span>{t('Sign out this device?')}</span>
                  <button type="button" class="btn btn-accent btn-sm" disabled={action.busy} onClick={() => void revoke(item)}>
                    {t('Revoke session')}
                  </button>
                  <button type="button" class="btn btn-quiet btn-sm" disabled={action.busy} onClick={() => setConfirming('')}>
                    {t('Cancel')}
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  class="btn btn-quiet btn-sm"
                  aria-label={`${t('Revoke session')}: ${device}`}
                  disabled={action.busy}
                  onClick={() => setConfirming(item.id)}
                >
                  {t('Revoke session')}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {others.length === 0 && <p class="ap-hint">{t('No other active sessions')}</p>}
      <p class="ap-hint" role="status">
        {announce}
      </p>
      {action.error && <ErrorNote i18n={i18n} error={action.error} />}
      {confirming === 'all' ? (
        <div class="ap-confirm" role="group" aria-label={t('Sign out everywhere')}>
          <span>{t('This includes this device.')}</span>
          <button type="button" class="btn btn-accent btn-sm" disabled={action.busy} onClick={() => void revokeAll()}>
            {t('Sign out everywhere')}
          </button>
          <button type="button" class="btn btn-quiet btn-sm" disabled={action.busy} onClick={() => setConfirming('')}>
            {t('Cancel')}
          </button>
        </div>
      ) : (
        <button type="button" class="btn btn-ghost" disabled={action.busy} onClick={() => setConfirming('all')}>
          {t('Sign out everywhere')}
        </button>
      )}
    </>
  );
}
