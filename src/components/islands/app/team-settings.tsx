import { useState } from 'preact/hooks';
import type { LangProps } from '../../../i18n/app';
import { api } from '../../../lib/api';
import { refreshSession } from '../../../lib/session';
import { MembersSection, ROLE_LABELS, canManage } from './members';
import { ErrorNote, NewWorkspaceForm, PageHead, SaveRow, Section, WithWorkspace, useAction, type Ready } from './ui';
import { IntegrationsSection, LimitsSection, canManageWorkspace } from './workspace-settings';

function TeamDetails({ i18n, workspace }: Ready) {
  const { t } = i18n;
  const { busy, error, run } = useAction(i18n);
  const [saved, setSaved] = useState(false);
  // The backend enforces the same rule.
  const isAdmin = workspace.role === 'OWNER' || workspace.role === 'ADMIN';
  const editable = workspace.description !== undefined;
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget as HTMLFormElement);
    const text = (key: string) => String(values.get(key)).trim();
    if (!text('name')) return;
    if (await run(() => api.updateWorkspace(workspace.id, { name: text('name'), description: text('description') || null }))) {
      setSaved(true);
      refreshSession();
    }
  };
  return (
    <form class="ap-form single" onSubmit={(event) => void submit(event)} onInput={() => setSaved(false)}>
      <div class="field">
        <label class="label" for="team-name">{t('Name')}</label>
        <input id="team-name" name="name" class="input" required maxLength={100} defaultValue={workspace.name} disabled={!isAdmin || !editable} />
      </div>
      <div class="field">
        <label class="label" for="team-description">{t('Description (optional)')}</label>
        <textarea id="team-description" name="description" class="textarea" rows={3} maxLength={500} defaultValue={workspace.description ?? ''} disabled={!isAdmin || !editable} />
      </div>
      {error && <ErrorNote i18n={i18n} error={error} />}
      {isAdmin ? (
        <SaveRow t={t} busy={busy} editable={editable} saved={saved ? t('Team saved.') : ''} label={t('Save changes')} />
      ) : (
        <p class="ap-hint">{t('Only team admins can change this.')}</p>
      )}
    </form>
  );
}

function TeamSettings(ready: Ready) {
  const { i18n, workspace } = ready;
  const { t } = i18n;
  return (
    <>
      <PageHead title={t('Team settings')} />
      <Section
        id="team"
        title={t('Team')}
        text={t('You’re in {name} as {role}.', { name: workspace.name, role: t(ROLE_LABELS[workspace.role]).toLowerCase() })}
      >
        <TeamDetails {...ready} />
      </Section>
      <Section
        id="members"
        title={t('Members')}
        text={canManage(workspace.role) ? t('Invite people, change their role or remove them.') : t('People in this workspace. Owners and admins manage them.')}
      >
        <MembersSection i18n={i18n} />
      </Section>
      {canManageWorkspace(workspace.role) && (
        <Section id="limits" title={t('Spending limit')} text={t('A monthly budget for model cost, with email alerts and an optional hard stop.')}>
          <LimitsSection i18n={i18n} workspaceId={workspace.id} />
        </Section>
      )}
      <Section id="integrations" title={t('Integrations')} text={t('Model provider keys and databases shared by everyone in this workspace.')}>
        <IntegrationsSection i18n={i18n} workspaceId={workspace.id} role={workspace.role} />
      </Section>
      <Section id="workspace" title={t('New workspace')} text={t('Start another team with its own projects and members.')}>
        <NewWorkspaceForm i18n={i18n} />
      </Section>
    </>
  );
}

export default function TeamSettingsView({ lang }: LangProps) {
  return <WithWorkspace lang={lang}>{(ready) => <TeamSettings {...ready} />}</WithWorkspace>;
}
