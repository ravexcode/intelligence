import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { ExternalLink, FolderGit2, GitPullRequest, CircleDot, RefreshCw } from 'lucide-preact';
import type { AppI18n, LangProps } from '../../../i18n/app';
import { api, type GitHubStatus, type IssueQuery, type Repository } from '../../../lib/api';
import {
  Empty,
  ErrorNote,
  Field,
  LoadState,
  LoadStatus,
  NoResults,
  PageHead,
  WithWorkspace,
  formatDate,
  useAction,
  useLoad,
  type Ready,
} from './ui';

const ADMINS = ['OWNER', 'ADMIN'];

/** Why GitHub sent the person back without connecting (`?github=error&reason=`). */
export const SETUP_ERRORS: Record<string, string> = {
  not_configured: 'GitHub is unavailable',
  forbidden: 'Your GitHub account can’t access that installation, or you aren’t a workspace admin.',
  installation_in_use: 'That GitHub installation is already connected to another workspace.',
  invalid_state: 'The connection link expired. Try again.',
};

/** The two GitHub views link to each other. */
function Tabs({ i18n, active }: { i18n: AppI18n; active: 'repositories' | 'issues' }) {
  const { t, l } = i18n;
  return (
    <nav class="ap-choices ap-tabs" aria-label={t('GitHub')}>
      <a href={l('/dashboard/repositories')} aria-current={active === 'repositories' ? 'page' : undefined}>
        <FolderGit2 size={15} aria-hidden="true" /> {t('Repositories')}
      </a>
      <a href={l('/dashboard/issues')} aria-current={active === 'issues' ? 'page' : undefined}>
        <CircleDot size={15} aria-hidden="true" /> {t('Issues')}
      </a>
    </nav>
  );
}

/** Reads and clears the result GitHub's setup redirect left in the URL. */
function useSetupResult(t: AppI18n['t']) {
  const [result, setResult] = useState<{ tone: 'ok' | 'error'; text: string }>();
  useEffect(() => {
    const url = new URL(window.location.href);
    const outcome = url.searchParams.get('github');
    if (!outcome) return;
    const reason = url.searchParams.get('reason') ?? '';
    setResult(
      outcome === 'connected'
        ? { tone: 'ok', text: t('GitHub connected.') }
        : { tone: 'error', text: SETUP_ERRORS[reason] ? t(SETUP_ERRORS[reason]) : t('GitHub couldn’t be connected. Try again.') },
    );
    url.searchParams.delete('github');
    url.searchParams.delete('reason');
    window.history.replaceState(null, '', url.pathname + url.search);
  }, []);
  return result;
}

/**
 * The single door to GitHub for both views: not configured, not connected,
 * suspended, syncing, failed, or connected. Children render once connected.
 */
function GitHubGate({
  i18n,
  workspace,
  active,
  title,
  sub,
  children,
}: Ready & {
  active: 'repositories' | 'issues';
  title: string;
  sub: string;
  children: (status: GitHubStatus, synced: number) => ComponentChildren;
}) {
  const { t, lang } = i18n;
  const state = useLoad(() => api.github(workspace.id), [workspace.id]);
  const install = useAction(i18n);
  const sync = useAction(i18n);
  const [synced, setSynced] = useState(0);
  const [syncNote, setSyncNote] = useState('');
  const setup = useSetupResult(t);
  const isAdmin = ADMINS.includes(workspace.role);
  const canSync = workspace.role !== 'VIEWER';

  return (
    <>
      <PageHead title={title} sub={sub} />
      <Tabs i18n={i18n} active={active} />
      {setup && (
        <p class={setup.tone === 'ok' ? 'ap-note' : 'ap-field-error'} role="status">
          {setup.text}
        </p>
      )}
      <LoadState i18n={i18n} state={state}>
        {(status) => {
          if (!status.configured) {
            return (
              <Empty title={t('GitHub is unavailable')}>
                <p>{t('The GitHub App isn’t configured on this server yet.')}</p>
              </Empty>
            );
          }
          if (!status.installation) {
            return (
              <Empty title={t('GitHub isn’t connected')}>
                <p>{t('Connect the GitHub App and choose the repositories this workspace can read.')}</p>
                {isAdmin ? (
                  <button
                    type="button"
                    class="btn btn-accent"
                    disabled={install.busy}
                    onClick={() => void install.run(async () => window.location.assign((await api.installGitHub(workspace.id)).url))}
                  >
                    {t('Connect GitHub')}
                  </button>
                ) : (
                  <p>{t('Ask a workspace owner or admin to connect GitHub.')}</p>
                )}
                {install.error && <ErrorNote i18n={i18n} error={install.error} />}
              </Empty>
            );
          }
          const { installation } = status;
          return (
            <>
              <div class="ap-gh-bar">
                <p class="ap-meta">
                  <span>{t('Connected to {account}', { account: installation.accountLogin })}</span>
                  {installation.suspendedAt && (
                    <span class="ap-status wait">{t('Suspended on GitHub since {date}', { date: formatDate(installation.suspendedAt, lang) })}</span>
                  )}
                </p>
                {canSync && (
                  <button
                    type="button"
                    class="btn btn-soft btn-sm"
                    disabled={sync.busy}
                    onClick={() => {
                      setSyncNote('');
                      void sync
                        .run(async () => {
                          const result = await api.syncGitHub(workspace.id);
                          setSyncNote(t('Synced {repositories} repositories and {issues} issues.', result));
                        })
                        .then((ok) => {
                          if (!ok) return;
                          setSynced((count) => count + 1);
                          void state.reload();
                        });
                    }}
                  >
                    <RefreshCw size={14} class={sync.busy ? 'ap-spin' : ''} /> {sync.busy ? t('Syncing…') : t('Sync')}
                  </button>
                )}
              </div>
              <p class="ap-hint" role="status">
                {syncNote}
              </p>
              {sync.error && <ErrorNote i18n={i18n} error={sync.error} />}
              {children(status, synced)}
            </>
          );
        }}
      </LoadState>
    </>
  );
}

function RepositoryList({ i18n, workspace, synced }: Ready & { synced: number }) {
  const { t, l } = i18n;
  const state = useLoad(() => api.repositories(workspace.id).then(({ data }) => data), [workspace.id, synced]);
  return (
    <>
      <LoadStatus i18n={i18n} state={state} />
      {state.data?.length === 0 && (
        <Empty title={t('No repositories available')}>
          <p>{t('Choose repositories in the GitHub App settings, then sync.')}</p>
        </Empty>
      )}
      {state.data && state.data.length > 0 && (
        <ul class="ap-cards">
          {state.data.map((repo) => (
            <li key={repo.id}>
              <h3>
                <a class="ap-link" href={repo.htmlUrl} target="_blank" rel="noopener noreferrer">
                  {repo.fullName} <ExternalLink size={13} aria-label={t('opens GitHub')} />
                </a>
              </h3>
              <div class="ap-pills">
                <span class="ap-pill">{repo.private ? t('Private') : t('Public')}</span>
                {repo.defaultBranch && <span class="ap-pill">{repo.defaultBranch}</span>}
                <a class="ap-pill" href={l(`/dashboard/issues?repo=${repo.id}`)}>
                  {repo.issueCount === 1 ? t('1 issue or pull request') : t('{count} issues and pull requests', { count: repo.issueCount })}
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export const DEFAULT_ISSUE_FILTERS: Required<IssueQuery> = { repositoryId: '', state: 'open', type: 'all' };

function IssueList({ i18n, workspace, synced }: Ready & { synced: number }) {
  const { t, lang } = i18n;
  const [filters, setFilters] = useState<Required<IssueQuery>>(() => ({
    ...DEFAULT_ISSUE_FILTERS,
    repositoryId: new URLSearchParams(window.location.search).get('repo') ?? '',
  }));
  const repos = useLoad(() => api.repositories(workspace.id).then(({ data }) => data), [workspace.id, synced]);
  const issues = useLoad(() => api.issues(workspace.id, filters).then(({ data }) => data), [workspace.id, synced, filters.repositoryId, filters.state, filters.type]);
  const filtered = (Object.keys(DEFAULT_ISSUE_FILTERS) as (keyof IssueQuery)[]).some((key) => filters[key] !== DEFAULT_ISSUE_FILTERS[key]);
  const total = (repos.data ?? []).reduce((sum: number, repo: Repository) => sum + repo.issueCount, 0);
  const set = (change: Partial<IssueQuery>) => setFilters((current) => ({ ...current, ...change }));

  return (
    <>
      <div class="ap-issue-filters" role="group" aria-label={t('Filters')}>
        <Field t={t} id="is-repo" label={t('Repository')}>
          <select id="is-repo" class="select" value={filters.repositoryId} onChange={(event) => set({ repositoryId: event.currentTarget.value })}>
            <option value="">{t('All repositories')}</option>
            {repos.data?.map((repo) => (
              <option key={repo.id} value={repo.id}>
                {repo.fullName}
              </option>
            ))}
          </select>
        </Field>
        <Field t={t} id="is-state" label={t('State')}>
          <select id="is-state" class="select" value={filters.state} onChange={(event) => set({ state: event.currentTarget.value as IssueQuery['state'] })}>
            <option value="open">{t('Open')}</option>
            <option value="closed">{t('Closed')}</option>
            <option value="all">{t('Any state')}</option>
          </select>
        </Field>
        <Field t={t} id="is-type" label={t('Type')}>
          <select id="is-type" class="select" value={filters.type} onChange={(event) => set({ type: event.currentTarget.value as IssueQuery['type'] })}>
            <option value="all">{t('Issues and pull requests')}</option>
            <option value="issue">{t('Issues')}</option>
            <option value="pull_request">{t('Pull requests')}</option>
          </select>
        </Field>
      </div>
      <LoadStatus i18n={i18n} state={issues} />
      {issues.data?.length === 0 &&
        (filtered ? (
          <NoResults t={t} clear={() => setFilters(DEFAULT_ISSUE_FILTERS)} />
        ) : (
          <Empty title={total === 0 ? t('No issues yet') : t('No open issues or pull requests')}>
            <p>{t('Issues and pull requests appear here after a sync.')}</p>
          </Empty>
        ))}
      {issues.data && issues.data.length > 0 && (
        <ul class="ap-issues">
          {issues.data.map((issue) => {
            const state = issue.isPullRequest && issue.merged ? 'merged' : issue.state;
            return (
              <li key={issue.id}>
                {issue.isPullRequest ? (
                  <GitPullRequest size={16} aria-label={t('Pull request')} />
                ) : (
                  <CircleDot size={16} aria-label={t('Issue')} />
                )}
                <div>
                  <a class="ap-link" href={issue.htmlUrl} target="_blank" rel="noopener noreferrer">
                    {issue.title}
                  </a>
                  <p class="ap-meta">
                    <span>
                      {issue.repository} #{issue.number}
                    </span>
                    <span class={`ap-status ${state === 'open' ? 'live' : state === 'merged' ? 'done' : 'idle'}`}>
                      {state === 'open' ? t('Open') : state === 'merged' ? t('Merged') : t('Closed')}
                    </span>
                    {issue.isPullRequest && issue.headRef && (
                      <span class="ap-branch" title={t('Branch')}>
                        <code>{issue.headRef}</code> → <code>{issue.baseRef ?? '–'}</code>
                        {issue.headRef.startsWith('intelligence/') && <> <span class="ap-pill accent">{t('Opened by Intelligence')}</span></>}
                      </span>
                    )}
                    {issue.githubUpdatedAt && <span>{t('Updated {date}', { date: formatDate(issue.githubUpdatedAt, lang) })}</span>}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

export function RepositoriesView({ lang }: LangProps) {
  return (
    <WithWorkspace lang={lang}>
      {(ready) => (
        <GitHubGate {...ready} active="repositories" title={ready.i18n.t('Repositories')} sub={ready.i18n.t('GitHub repositories this workspace can read.')}>
          {(_status, synced) => <RepositoryList {...ready} synced={synced} />}
        </GitHubGate>
      )}
    </WithWorkspace>
  );
}

export function IssuesView({ lang }: LangProps) {
  return (
    <WithWorkspace lang={lang}>
      {(ready) => (
        <GitHubGate {...ready} active="issues" title={ready.i18n.t('Issues')} sub={ready.i18n.t('GitHub issues and pull requests of your repositories. Read only.')}>
          {(_status, synced) => <IssueList {...ready} synced={synced} />}
        </GitHubGate>
      )}
    </WithWorkspace>
  );
}
