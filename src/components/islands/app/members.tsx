import { useState } from 'preact/hooks';
import { MailPlus } from 'lucide-preact';
import type { AppI18n, LangProps } from '../../../i18n/app';
import { api, type Invitation, type Member, type WorkspaceRole } from '../../../lib/api';
import { leftWorkspace } from '../../../lib/session';
import { Block, ErrorNote, Field, PageHead, WithWorkspace, formatDate, useAction, useLoad, type Ready } from './ui';

export const ROLE_LABELS: Record<WorkspaceRole, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MEMBER: 'Member',
  VIEWER: 'Viewer',
};

const ROLES = Object.keys(ROLE_LABELS) as WorkspaceRole[];

/** Same rules as backend/src/routes/members.ts: only an OWNER gives, changes or removes OWNER. */
export function rolesFor(actor: WorkspaceRole): WorkspaceRole[] {
  return actor === 'OWNER' ? ROLES : ROLES.filter((role) => role !== 'OWNER');
}

export const canManage = (role: WorkspaceRole) => role === 'OWNER' || role === 'ADMIN';

export function canChange(actor: WorkspaceRole, target: Member, me: string): boolean {
  return canManage(actor) && target.id !== me && (actor === 'OWNER' || target.role !== 'OWNER');
}

export function canRemove(actor: WorkspaceRole, target: Member, me: string): boolean {
  return target.id === me || canChange(actor, target, me);
}

function InviteForm({ i18n, workspace, onSent }: Ready & { onSent: () => Promise<void> }) {
  const { t } = i18n;
  const send = useAction(i18n);
  const [sent, setSent] = useState('');
  return (
    <form
      class="ap-inline-form mb-invite"
      onSubmit={(event) => {
        event.preventDefault();
        if (send.busy) return;
        const form = event.currentTarget as HTMLFormElement;
        const values = new FormData(form);
        const email = String(values.get('email') ?? '').trim();
        const role = String(values.get('role')) as WorkspaceRole;
        if (!email) return;
        setSent('');
        void send
          .run(async () => {
            await api.invite(workspace.id, email, role);
            await onSent();
          })
          .then((ok) => {
            if (!ok) return;
            form.reset();
            setSent(t('Invitation sent to {email}. It expires in 7 days.', { email }));
          });
      }}
    >
      <Field t={t} id="invite-email" label={t('Email to invite')}>
        <input id="invite-email" name="email" type="email" class="input" required maxLength={254} autoComplete="off" disabled={send.busy} />
      </Field>
      <Field t={t} id="invite-role" label={t('Role')}>
        <select id="invite-role" name="role" class="select" disabled={send.busy}>
          {rolesFor(workspace.role).map((role) => (
            <option key={role} value={role} selected={role === 'MEMBER'}>
              {t(ROLE_LABELS[role])}
            </option>
          ))}
        </select>
      </Field>
      <button class="btn btn-accent" disabled={send.busy}>
        <MailPlus size={15} /> {send.busy ? t('Sending…') : t('Send invitation')}
      </button>
      <p class="ap-hint mb-wide" role="status">
        {sent}
      </p>
      {send.error && <ErrorNote i18n={i18n} error={send.error} />}
    </form>
  );
}

function MemberRow({
  i18n,
  workspace,
  member,
  me,
  soleOwner,
  onChanged,
  announce,
}: Ready & { member: Member; me: string; soleOwner: boolean; onChanged: () => Promise<void>; announce: (text: string) => void }) {
  const { t, lang } = i18n;
  const action = useAction(i18n);
  const [confirming, setConfirming] = useState(false);
  const self = member.id === me;
  const label = member.name ? `${member.name} (${member.email})` : member.email;

  const changeRole = (role: WorkspaceRole) => {
    if (role === member.role) return;
    announce('');
    void action
      .run(() => api.updateMember(workspace.id, member.id, role))
      .then(async (ok) => {
        await onChanged(); // On failure this puts the select back to the real role.
        if (ok) announce(t('{email} is now {role}.', { email: member.email, role: t(ROLE_LABELS[role]).toLowerCase() }));
      });
  };

  const remove = () =>
    void action.run(() => api.removeMember(workspace.id, member.id)).then(async (ok) => {
      setConfirming(false);
      if (!ok) return;
      if (self) return leftWorkspace();
      announce(t('{email} was removed.', { email: member.email }));
      await onChanged();
    });

  return (
    <tr>
      <th scope="row">
        <span class="ap-person">
          <span class="ap-avatar" aria-hidden="true">
            {(member.name || member.email).charAt(0).toUpperCase()}
          </span>
          <span>
            {member.name || member.email}
            {member.name && <small>{member.email}</small>}
            {self && <small>{t('You')}</small>}
          </span>
        </span>
      </th>
      <td data-label={t('Role')}>
        {canChange(workspace.role, member, me) ? (
          <label>
            <span class="sr-only">{t('Role of {email}', { email: member.email })}</span>
            <select class="select mb-role" value={member.role} disabled={action.busy} onChange={(event) => changeRole(event.currentTarget.value as WorkspaceRole)}>
              {rolesFor(workspace.role).map((role) => (
                <option key={role} value={role}>
                  {t(ROLE_LABELS[role])}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <span class="ap-pill">{t(ROLE_LABELS[member.role])}</span>
        )}
      </td>
      <td data-label={t('Joined')}>{formatDate(member.joinedAt, lang)}</td>
      <td class="mb-actions">
        {self && soleOwner ? (
          <span class="ap-hint">{t('Make someone else owner before leaving.')}</span>
        ) : (
          canRemove(workspace.role, member, me) &&
          (confirming ? (
            <span class="ap-actions">
              <span>{self ? t('Leave {name}?', { name: workspace.name }) : t('Remove {email}?', { email: member.email })}</span>
              <button type="button" class="btn btn-accent btn-sm" disabled={action.busy} onClick={remove}>
                {self ? t('Leave') : t('Remove')}
              </button>
              <button type="button" class="btn btn-quiet btn-sm" disabled={action.busy} onClick={() => setConfirming(false)}>
                {t('Cancel')}
              </button>
            </span>
          ) : (
            <button type="button" class="btn btn-ghost btn-sm" aria-label={self ? t('Leave workspace') : t('Remove {email}', { email: label })} onClick={() => setConfirming(true)}>
              {self ? t('Leave workspace') : t('Remove')}
            </button>
          ))
        )}
        {action.error && <ErrorNote i18n={i18n} error={action.error} />}
      </td>
    </tr>
  );
}

function PendingRow({ i18n, workspace, invitation, onChanged, announce }: Ready & { invitation: Invitation; onChanged: () => Promise<void>; announce: (text: string) => void }) {
  const { t, lang } = i18n;
  const action = useAction(i18n);
  const [confirming, setConfirming] = useState(false);
  const revoke = () =>
    void action.run(() => api.revokeInvitation(workspace.id, invitation.id)).then(async (ok) => {
      setConfirming(false);
      if (ok) announce(t('Invitation to {email} revoked.', { email: invitation.email }));
      // Reload either way: a 404 means it was accepted or expired meanwhile.
      await onChanged();
    });
  return (
    <tr>
      <th scope="row">{invitation.email}</th>
      <td data-label={t('Role')}>
        <span class="ap-pill">{t(ROLE_LABELS[invitation.role])}</span>
      </td>
      <td data-label={t('Expires')}>{formatDate(invitation.expiresAt, lang)}</td>
      <td class="mb-actions">
        {confirming ? (
          <span class="ap-actions">
            <span>{t('Revoke this invitation?')}</span>
            <button type="button" class="btn btn-accent btn-sm" disabled={action.busy} onClick={revoke}>
              {t('Revoke')}
            </button>
            <button type="button" class="btn btn-quiet btn-sm" disabled={action.busy} onClick={() => setConfirming(false)}>
              {t('Cancel')}
            </button>
          </span>
        ) : (
          <button type="button" class="btn btn-ghost btn-sm" aria-label={t('Revoke invitation to {email}', { email: invitation.email })} onClick={() => setConfirming(true)}>
            {t('Revoke')}
          </button>
        )}
        {action.error && <ErrorNote i18n={i18n} error={action.error} />}
      </td>
    </tr>
  );
}

function Members(ready: Ready) {
  const { i18n, workspace, session } = ready;
  const { t } = i18n;
  const manage = canManage(workspace.role);
  const [announcement, setAnnouncement] = useState('');
  const members = useLoad(() => api.members(workspace.id).then(({ data }) => data), [workspace.id]);
  const invitations = useLoad(
    () => (manage ? api.invitations(workspace.id).then(({ data }) => data) : Promise.resolve([] as Invitation[])),
    [workspace.id],
  );
  const me = session.user.sub;

  return (
    <>
      <PageHead
        title={t('Members')}
        sub={manage ? t('Invite people, change their role or remove them.') : t('People in this workspace. Owners and admins manage them.')}
      />
      {manage && <InviteForm {...ready} onSent={invitations.reload} />}
      <p class="sr-only" role="status">
        {announcement}
      </p>
      <Block i18n={i18n} state={members} id="members-list" title={t('People')}>
        {(list) => (
          <div class="ap-table-wrap">
            <table class="ap-table">
              <thead>
                <tr>
                  <th scope="col">{t('Email')}</th>
                  <th scope="col">{t('Role')}</th>
                  <th scope="col">{t('Joined')}</th>
                  <th scope="col">
                    <span class="sr-only">{t('Actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((member) => (
                  <MemberRow
                    key={`${member.id}-${member.role}`}
                    {...ready}
                    member={member}
                    me={me}
                    soleOwner={list.filter((item) => item.role === 'OWNER').length === 1 && member.role === 'OWNER'}
                    onChanged={members.reload}
                    announce={setAnnouncement}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Block>
      {manage && (
        <Block i18n={i18n} state={invitations} id="invitations-list" title={t('Pending invitations')}>
          {(list) =>
            list.length === 0 ? (
              <p class="ap-none">{t('No pending invitations.')}</p>
            ) : (
              <div class="ap-table-wrap">
                <table class="ap-table">
                  <thead>
                    <tr>
                      <th scope="col">{t('Email')}</th>
                      <th scope="col">{t('Role')}</th>
                      <th scope="col">{t('Expires')}</th>
                      <th scope="col">
                        <span class="sr-only">{t('Actions')}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((invitation) => (
                      <PendingRow key={invitation.id} {...ready} invitation={invitation} onChanged={invitations.reload} announce={setAnnouncement} />
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        </Block>
      )}
    </>
  );
}

export function MembersSection({ i18n }: { i18n: AppI18n }) {
  return (
    <a class="btn btn-ghost" href={i18n.l('/user/profiles')}>
      {i18n.t('Manage members')}
    </a>
  );
}

export default function MembersView({ lang }: LangProps) {
  return <WithWorkspace lang={lang}>{(ready) => <Members {...ready} />}</WithWorkspace>;
}
