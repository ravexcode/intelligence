import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ChevronDown, LogOut, Plus, Settings } from 'lucide-preact';
import { appI18n, type LangProps } from '../../../i18n/app';
import { loadSession, onSessionChange, selectWorkspace, signOut } from '../../../lib/session';
import { ErrorNote, useLoad } from './ui';

function useSession() {
  const { data, reload } = useLoad(loadSession, []);
  useEffect(() => onSessionChange(() => void reload()), []);
  return data;
}

export function WorkspaceSwitcher({ lang }: LangProps) {
  const { t, l } = appI18n(lang);
  const data = useSession();
  const current = data?.workspace;
  return (
    <details class="ap-menu">
      <summary>
        <span class="ap-menu-name">{current?.name ?? t('Workspace')}</span>
        <ChevronDown size={14} />
      </summary>
      <div class="ap-menu-pop">
        {data?.workspaces.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-current={item.id === current?.id ? 'true' : undefined}
            onClick={() => selectWorkspace(item.id)}
          >
            {item.name}
          </button>
        ))}
        <a href={l('/dashboard/settings#workspace')}>
          <Plus size={15} /> {t('New workspace')}
        </a>
      </div>
    </details>
  );
}

/** `children` are the static links the layout adds to the menu. */
export function UserMenu({ lang, children }: LangProps & { children?: ComponentChildren }) {
  const i18n = appI18n(lang);
  const { t, l } = i18n;
  const data = useSession();
  const menu = useRef<HTMLDetailsElement>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>();
  const email = data?.user.email ?? t('Account');
  const name = data?.user.name || email.split('@')[0]!;

  // A sign-out the server did not confirm keeps the page and says so.
  const leave = async () => {
    setBusy(true);
    setFailure(undefined);
    try {
      await signOut();
    } catch (error) {
      setFailure(error);
      setBusy(false);
      if (menu.current) menu.current.open = true;
    }
  };

  return (
    <details class="ap-menu up ap-profile" ref={menu}>
      <summary>
        <span class="ap-avatar" aria-hidden="true">
          {name.charAt(0).toUpperCase()}
        </span>
        <span class="ap-menu-name">
          {name}
          {data?.user.email && <small>{email}</small>}
        </span>
        <ChevronDown size={14} />
      </summary>
      <div class="ap-menu-pop">
        <a href={l('/user/settings')}>
          <Settings size={15} /> {t('Your settings')}
        </a>
        {children}
        <button type="button" disabled={busy} onClick={() => void leave()}>
          <LogOut size={15} /> {t('Sign out')}
        </button>
        {failure !== undefined && <ErrorNote i18n={i18n} error={failure} />}
      </div>
    </details>
  );
}
