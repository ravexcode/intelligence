import type { LangProps } from '../../../i18n/app';
import { api, type WorkspaceRole } from '../../../lib/api';
import { ErrorNote, Loading, PageHead, WithWorkspace, formatDate, useLoad, type Ready } from './ui';

export const ROLE_LABELS: Record<WorkspaceRole, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MEMBER: 'Member',
  VIEWER: 'Viewer',
};

function Members({ i18n, workspace }: Ready) {
  const { t, lang } = i18n;
  const { data, error, reload } = useLoad(() => api.members(workspace.id), [workspace.id]);
  return (
    <>
      <PageHead title={t('Members')} sub={t('Invitations aren’t available yet.')} />
      {error !== undefined && <ErrorNote i18n={i18n} error={error} retry={() => void reload()} />}
      {!data && error === undefined && <Loading t={t} />}
      {data && (
        <div class="ap-table-wrap">
          <table class="ap-table">
            <thead>
              <tr>
                <th scope="col">{t('Email')}</th>
                <th scope="col">{t('Role')}</th>
                <th scope="col">{t('Joined')}</th>
              </tr>
            </thead>
            <tbody>
              {data.data.map((member) => (
                <tr key={member.id}>
                  <th scope="row">
                    <span class="ap-person">
                      <span class="ap-avatar" aria-hidden="true">
                        {member.email.charAt(0).toUpperCase()}
                      </span>
                      {member.email}
                    </span>
                  </th>
                  <td>
                    <span class="ap-pill">{t(ROLE_LABELS[member.role])}</span>
                  </td>
                  <td data-label={t('Joined')}>{formatDate(member.joinedAt, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function MembersView({ lang }: LangProps) {
  return <WithWorkspace lang={lang}>{(ready) => <Members {...ready} />}</WithWorkspace>;
}
