import { useState } from 'preact/hooks';
import type { AppI18n, LangProps } from '../../../i18n/app';
import { api, type Approval } from '../../../lib/api';
import { Empty, ErrorNote, Loading, PageHead, Status, WithWorkspace, formatDate, useAction, useLoad, type Ready } from './ui';

interface DecisionProps {
  i18n: AppI18n;
  approvalId: string;
  onChange: () => unknown;
}

export function Decision({ i18n, approvalId, onChange }: DecisionProps) {
  const { t } = i18n;
  const [note, setNote] = useState('');
  const { busy, error, run } = useAction(i18n);
  const decide = async (decision: 'approve' | 'reject') => {
    await run(() => api.decide(approvalId, decision, note.trim()));
    await onChange(); // Also after an error: someone else may have decided.
  };
  return (
    <div class="ap-decision">
      <label class="sr-only" for={`note-${approvalId}`}>
        {t('Note (optional)')}
      </label>
      <input
        id={`note-${approvalId}`}
        class="input"
        placeholder={t('Note (optional)')}
        value={note}
        onInput={(event) => setNote(event.currentTarget.value)}
      />
      <button type="button" class="btn btn-accent" disabled={busy} onClick={() => void decide('approve')}>
        {t('Approve')}
      </button>
      <button type="button" class="btn btn-ghost" disabled={busy} onClick={() => void decide('reject')}>
        {t('Reject')}
      </button>
      {error && <ErrorNote i18n={i18n} error={error} />}
    </div>
  );
}

export function ApprovalList({
  i18n,
  items,
  canDecide,
  onChange,
}: {
  i18n: AppI18n;
  items: Approval[];
  canDecide: boolean;
  onChange: () => unknown;
}) {
  const { t, l, lang } = i18n;
  return (
    <ul class="ap-approvals">
      {items.map((item) => (
        <li key={item.id}>
          <div class="ap-approval-text">
            <p class="ap-approval-message">{item.request?.message ?? t('This run needs a decision to continue.')}</p>
            <p class="ap-meta">
              <a href={l(`/dashboard/runs?id=${item.runId}`)}>{item.workflow.name}</a>
              <span>{formatDate(item.createdAt, lang)}</span>
              {item.status !== 'PENDING' && <Status value={item.status} t={t} />}
            </p>
            {item.status !== 'PENDING' && item.message && <p class="ap-meta">{item.message}</p>}
          </div>
          {item.status === 'PENDING' && canDecide && (
            <Decision i18n={i18n} approvalId={item.id} onChange={onChange} />
          )}
        </li>
      ))}
    </ul>
  );
}

function Approvals({ i18n, workspace }: Ready) {
  const { t } = i18n;
  const { data, error, reload } = useLoad(() => api.approvals(workspace.id), [workspace.id], 10_000);
  const pending = data?.data.filter((item) => item.status === 'PENDING') ?? [];
  const decided = data?.data.filter((item) => item.status !== 'PENDING') ?? [];
  const canDecide = workspace.role !== 'VIEWER';
  return (
    <>
      <PageHead title={t('Approvals')} sub={t('Runs that stopped to ask a person before they continue.')} />
      {error !== undefined && <ErrorNote i18n={i18n} error={error} retry={() => void reload()} />}
      {!data && error === undefined && <Loading t={t} />}
      {data && pending.length === 0 && (
        <Empty title={t('Nothing is waiting for you')}>
          <p>{t('Runs appear here when they reach an approval step.')}</p>
        </Empty>
      )}
      <ApprovalList i18n={i18n} items={pending} canDecide={canDecide} onChange={reload} />
      {decided.length > 0 && (
        <section class="ap-section">
          <h2>{t('Decided')}</h2>
          <ApprovalList i18n={i18n} items={decided} canDecide={false} onChange={reload} />
        </section>
      )}
    </>
  );
}

export default function ApprovalsView({ lang }: LangProps) {
  return <WithWorkspace lang={lang}>{(ready) => <Approvals {...ready} />}</WithWorkspace>;
}
