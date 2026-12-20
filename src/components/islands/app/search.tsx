import { useEffect, useRef, useState } from 'preact/hooks';
import type { LangProps } from '../../../i18n/app';
import { api } from '../../../lib/api';
import { Empty, ErrorNote, Loading, PageHead, WithWorkspace, formatDate, useLoad, type Ready } from './ui';

const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function Search({ i18n, workspace }: Ready) {
  const { t, l, lang } = i18n;
  const [query, setQuery] = useState(() => new URLSearchParams(window.location.search).get('q') ?? '');
  const input = useRef<HTMLInputElement>(null);
  const { data, error, reload } = useLoad(async () => {
    const [workflows, runs, members] = await Promise.all([
      api.workflows(workspace.id),
      api.runs(workspace.id, { limit: 100 }),
      api.members(workspace.id),
    ]);
    const items = [
      ...workflows.data.map((item) => ({ kind: t('Workflows'), title: item.name, note: item.description ?? '', href: `/dashboard/workflows?id=${item.id}` })),
      ...runs.data.map((item) => ({ kind: t('Runs'), title: item.workflow.name, note: formatDate(item.createdAt, lang), href: `/dashboard/runs?id=${item.id}` })),
      ...members.data.map((item) => ({ kind: t('Members'), title: item.email, note: '', href: '/user/profiles' })),
    ];
    return { items, moreRuns: Boolean(runs.nextCursor) };
  }, [workspace.id]);

  useEffect(() => {
    input.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pages = [
    ['Workflows', '/dashboard/workflows'],
    ['Runs', '/dashboard/runs'],
    ['Approvals', '/dashboard/approvals'],
    ['Usage', '/dashboard/usage'],
    ['Members', '/user/profiles'],
    ['Team settings', '/dashboard/settings'],
    ['Your settings', '/user/settings'],
    ['Documentation', '/product/mcp'],
  ].map(([title, href]) => ({ kind: t('Pages'), title: t(title as string), note: '', href: href as string }));
  const needle = normalize(query.trim());
  const results = [...pages, ...(data?.items ?? [])]
    .filter((item) => normalize(`${item.title} ${item.note} ${item.kind}`).includes(needle))
    .slice(0, 50);

  return (
    <>
      <PageHead title={t('Search')} />
      <label class="sr-only" for="search-q">
        {t('Search the workspace')}
      </label>
      <input
        ref={input}
        id="search-q"
        class="input ap-search"
        type="search"
        placeholder={t('Workflows, runs, people…')}
        value={query}
        onInput={(event) => setQuery(event.currentTarget.value)}
      />
      {error !== undefined && <ErrorNote i18n={i18n} error={error} retry={() => void reload()} />}
      {!data && error === undefined && <Loading t={t} />}
      {data && results.length === 0 && <Empty title={t('No results for “{query}”', { query })} />}
      {[...new Set(results.map((item) => item.kind))].map((kind) => (
        <section class="ap-group" key={kind}>
          <h2 class="ap-kicker">{kind}</h2>
          <ul class="ap-results">
            {results
              .filter((item) => item.kind === kind)
              .map((item) => (
                <li key={item.href + item.title}>
                  <a href={l(item.href)}>
                    <strong>{item.title}</strong>
                    <span>{item.note}</span>
                  </a>
                </li>
              ))}
          </ul>
        </section>
      ))}
      {data?.moreRuns && (
        <p class="ap-meta">
          {t('Search covers the latest 100 runs.')} <a href={l('/dashboard/runs')}>{t('See all')}</a>
        </p>
      )}
    </>
  );
}

export default function SearchView({ lang }: LangProps) {
  return <WithWorkspace lang={lang}>{(ready) => <Search {...ready} />}</WithWorkspace>;
}
