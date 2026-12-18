import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  ArrowUpRight,
  BookOpen,
  Clock3,
  CornerDownLeft,
  FileText,
  History,
  LayoutDashboard,
  Play,
  Search,
  SearchX,
  Sparkles,
  Users,
  X,
} from 'lucide-preact';
import { profiles, recentRuns } from '../../data/site';

type ResultType = 'page' | 'person' | 'run' | 'doc';

type SearchItem = {
  id: string;
  type: ResultType;
  title: string;
  subtitle: string;
  href: string;
  meta?: string;
  status?: string;
  keywords?: string[];
};

const GROUP: Record<ResultType, { label: string; icon: typeof Search }> = {
  page: { label: 'Pages', icon: LayoutDashboard },
  person: { label: 'People', icon: Users },
  run: { label: 'Runs', icon: Play },
  doc: { label: 'Docs', icon: BookOpen },
};

const ITEMS: SearchItem[] = [
  { id: 'p-dashboard', type: 'page', title: 'Dashboard', subtitle: 'Workspace overview · activity, runs and agents', href: '/dashboard', keywords: ['home', 'overview', 'kpi'] },
  { id: 'p-runs', type: 'page', title: 'Runs', subtitle: 'Live step status, tokens, cost and retries', href: '/dashboard/runs', keywords: ['executions', 'logs', 'history'] },
  { id: 'p-agents', type: 'page', title: 'Agents', subtitle: 'Version, test and compare agents in the playground', href: '/dashboard/agents', keywords: ['planner', 'coder', 'reviewer', 'scribe', 'models'] },
  { id: 'p-usage', type: 'page', title: 'Usage & billing', subtitle: 'Spend by project, agent and model', href: '/dashboard/usage', keywords: ['budget', 'invoice', 'cost', 'tokens'] },
  { id: 'p-settings', type: 'page', title: 'Settings', subtitle: 'Profile, appearance, notifications and security', href: '/user/settings', keywords: ['account', 'preferences', 'theme', 'api keys'] },
  { id: 'p-profiles', type: 'page', title: 'Profiles', subtitle: 'Workspace member directory', href: '/user/profiles', keywords: ['people', 'team', 'members', 'directory'] },
  { id: 'p-profile', type: 'page', title: 'Profile', subtitle: 'Account profile', href: '/user/profile', keywords: ['me', 'account', 'bio', 'avatar'] },
  { id: 'p-mcp', type: 'page', title: 'MCP docs', subtitle: 'Connect Intelligence to any MCP-compatible client', href: '/product/mcp', keywords: ['model context protocol', 'server', 'claude', 'cursor'] },
  { id: 'p-pricing', type: 'page', title: 'Pricing', subtitle: 'Free, Standard and Scale plans', href: '/product/pricing', keywords: ['plan', 'upgrade', 'billing', 'trial'] },
  { id: 'p-signin', type: 'page', title: 'Sign in', subtitle: 'Authentication and passkeys', href: '/auth/signin', keywords: ['login', 'auth', 'password'] },

  ...profiles.map<SearchItem>((p) => ({
    id: `u-${p.handle}`,
    type: 'person',
    title: p.name,
    subtitle: `${p.role} · ${p.team}`,
    href: '/user/profiles',
    meta: p.email,
    keywords: [p.handle, p.email, p.team, p.role, p.location, p.status],
  })),

  ...recentRuns.map<SearchItem>((r) => ({
    id: `r-${r.id}`,
    type: 'run',
    title: r.workflow,
    subtitle: `${r.steps} steps · ${r.duration}`,
    href: '/dashboard/runs',
    meta: r.id,
    status: r.status,
    keywords: [r.id, r.status, r.workflow, 'run'],
  })),

  { id: 'd-mcp', type: 'doc', title: 'MCP server setup', subtitle: 'Docs · connect Intelligence to Claude, Cursor or any MCP client', href: '/product/mcp', keywords: ['mcp', 'server', 'endpoint', 'tools'] },
  { id: 'd-keys', type: 'doc', title: 'API keys & scopes', subtitle: 'Docs · create, reveal and revoke workspace keys', href: '/user/settings', keywords: ['security', 'token', 'sk_live', 'cli'] },
  { id: 'd-budgets', type: 'doc', title: 'Budgets & alerts', subtitle: 'Docs · set a monthly cap before you hit the limit', href: '/dashboard/usage', keywords: ['spend', 'billing', 'limit', 'notification'] },
  { id: 'd-approvals', type: 'doc', title: 'Approvals & human-in-the-loop', subtitle: 'Docs · pause an agent run for a review', href: '/dashboard/agents', keywords: ['approve', 'review', 'checkpoint', 'agent'] },
  { id: 'd-github', type: 'doc', title: 'GitHub App installation', subtitle: 'Docs · link repositories and pull requests', href: '/product/mcp', keywords: ['github', 'repo', 'branch', 'pull request'] },
];

const RECENT_KEY = 'subq:user-search:recent';

const scoreItem = (item: SearchItem, q: string) => {
  const title = item.title.toLowerCase();
  if (title === q) return 5;
  if (title.startsWith(q)) return 4;
  if (title.includes(q)) return 3;
  if (item.subtitle.toLowerCase().includes(q)) return 2;
  if (item.meta?.toLowerCase().includes(q)) return 2;
  if (item.keywords?.some((k) => k.toLowerCase().includes(q))) return 1;
  return 0;
};

function Highlight({ text, q }: { text: string; q: string }) {
  const term = q.trim();
  if (!term) return <>{text}</>;
  const i = text.toLowerCase().indexOf(term.toLowerCase());
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + term.length)}</mark>
      {text.slice(i + term.length)}
    </>
  );
}

export default function UserSearch() {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | ResultType>('all');
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get('q');
    if (initial) setQuery(initial);
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) setRecent(parsed.filter((x): x is string => typeof x === 'string').slice(0, 5));
      }
    } catch {
      /* localStorage can be unavailable */
    }
    if (window.matchMedia('(min-width: 760px)').matches) inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const persistRecent = (list: string[]) => {
    setRecent(list);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(list));
    } catch {
      /* ignore */
    }
  };

  const pushRecent = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    persistRecent([clean, ...recent.filter((r) => r.toLowerCase() !== clean.toLowerCase())].slice(0, 5));
  };

  const removeRecent = (term: string) => persistRecent(recent.filter((r) => r !== term));

  const counts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = ITEMS.filter((i) => !q || scoreItem(i, q) > 0);
    return {
      all: base.length,
      page: base.filter((i) => i.type === 'page').length,
      person: base.filter((i) => i.type === 'person').length,
      run: base.filter((i) => i.type === 'run').length,
      doc: base.filter((i) => i.type === 'doc').length,
    } as Record<'all' | ResultType, number>;
  }, [query]);

  const { groups, flat } = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q && typeFilter === 'all') return { groups: [], flat: [] };
    const scored = ITEMS.map((item) => ({ item, score: q ? scoreItem(item, q) : 1 }))
      .filter((x) => x.score > 0 && (typeFilter === 'all' || x.item.type === typeFilter))
      .sort((a, b) => b.score - a.score);
    const order: ResultType[] = ['page', 'person', 'run', 'doc'];
    const groups = order
      .map((type) => ({
        type,
        label: GROUP[type].label,
        icon: GROUP[type].icon,
        items: scored.filter((x) => x.item.type === type).map((x) => x.item),
      }))
      .filter((g) => g.items.length > 0);
    return { groups, flat: groups.flatMap((g) => g.items) };
  }, [query, typeFilter]);

  useEffect(() => {
    setActive(0);
  }, [query, typeFilter]);

  const activeId = flat[active]?.id;
  useEffect(() => {
    if (!activeId) return;
    document.getElementById(`uq-opt-${activeId}`)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  const open = (item?: SearchItem) => {
    if (!item) return;
    pushRecent(query);
    window.location.assign(item.href);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (flat.length) setActive((i) => (i + 1) % flat.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (flat.length) setActive((i) => (i - 1 + flat.length) % flat.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      open(flat[active]);
    } else if (e.key === 'Escape') {
      if (query) {
        setQuery('');
        setTypeFilter('all');
      } else {
        inputRef.current?.blur();
      }
    }
  };

  const chips: { id: 'all' | ResultType; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'page', label: 'Pages' },
    { id: 'person', label: 'People' },
    { id: 'run', label: 'Runs' },
    { id: 'doc', label: 'Docs' },
  ];

  const suggestions = ITEMS.filter((i) => i.type === 'page').slice(0, 4);

  return (
    <div class="uq">
      <div class="uq-palette" role="search">
        <div class="uq-input-wrap">
          <Search size={18} strokeWidth={1.7} />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={flat.length > 0}
            aria-controls="uq-results"
            aria-activedescendant={activeId ? `uq-opt-${activeId}` : undefined}
            aria-autocomplete="list"
            aria-label="Search pages, people, runs and docs"
            placeholder="Search pages, people, runs and docs…"
            value={query}
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
            onKeyDown={onKeyDown}
          />
          {query ? (
            <button type="button" class="uq-clear" aria-label="Clear search" onClick={() => { setQuery(''); setTypeFilter('all'); inputRef.current?.focus(); }}>
              <X size={14} />
            </button>
          ) : (
            <kbd class="uq-kbd">⌘K</kbd>
          )}
        </div>

        <div class="uq-filters" role="group" aria-label="Result type">
          {chips.map((c) => (
            <button key={c.id} type="button" class={typeFilter === c.id ? 'on' : ''} aria-pressed={typeFilter === c.id} onClick={() => setTypeFilter(c.id)}>
              {c.label}
              <span>{counts[c.id]}</span>
            </button>
          ))}
        </div>

        <div class="uq-results" id="uq-results" role="listbox" aria-label="Search results">
          {!query.trim() && (
            <>
              {recent.length > 0 && (
                <div class="uq-recent">
                  <div class="uq-section-head">
                    <span><History size={12} /> Recent searches</span>
                    <button type="button" onClick={() => persistRecent([])}>Clear</button>
                  </div>
                  <div class="uq-recent-list">
                    {recent.map((term) => (
                      <span class="uq-recent-chip" key={term}>
                        <button type="button" class="uq-recent-go" onClick={() => { setQuery(term); inputRef.current?.focus(); }}>
                          <Clock3 size={12} /> {term}
                        </button>
                        <button type="button" class="uq-recent-x" aria-label={`Remove ${term}`} onClick={() => removeRecent(term)}>
                          <X size={10} />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {typeFilter === 'all' && (
                <div class="uq-recent">
                  <div class="uq-section-head">
                    <span><Sparkles size={12} /> Jump to</span>
                  </div>
                  <div class="uq-suggest">
                    {suggestions.map((s) => (
                      <a href={s.href} class="uq-suggest-item" key={s.id} onClick={() => pushRecent(s.title)}>
                        <span class="uq-suggest-ico"><FileText size={14} /></span>
                        <span>
                          <strong>{s.title}</strong>
                          <small>{s.subtitle}</small>
                        </span>
                        <ArrowUpRight size={13} />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {query.trim() && groups.length === 0 && (
            <div class="uq-empty">
              <span class="uq-empty-ico"><SearchX size={22} strokeWidth={1.6} /></span>
              <h3>No matches for “{query}”</h3>
              <p>Comprueba la búsqueda o prueba con el nombre de una página disponible.</p>
              <div class="uq-empty-actions">
                <button type="button" class="btn btn-ghost btn-sm" onClick={() => { setQuery(''); setTypeFilter('all'); inputRef.current?.focus(); }}>
                  Clear search
                </button>
                <a href="/dashboard" class="btn btn-primary btn-sm">Go to dashboard</a>
              </div>
            </div>
          )}

          {groups.map((g) => {
            const GroupIcon = g.icon;
            return (
              <div class="uq-group" key={g.type} role="group" aria-label={g.label}>
                <div class="uq-group-head">
                  <GroupIcon size={12} strokeWidth={1.7} />
                  <span>{g.label}</span>
                  <i>{g.items.length}</i>
                </div>
                {g.items.map((item) => {
                  const index = flat.indexOf(item);
                  const Icon = GROUP[item.type].icon;
                  return (
                    <a
                      href={item.href}
                      id={`uq-opt-${item.id}`}
                      role="option"
                      aria-selected={index === active}
                      class={`uq-item${index === active ? ' active' : ''}`}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => pushRecent(query || item.title)}
                      key={item.id}
                    >
                      <span class={`uq-ico ${item.type}`}><Icon size={15} strokeWidth={1.7} /></span>
                      <span class="uq-item-copy">
                        <span class="uq-item-title"><Highlight text={item.title} q={query} /></span>
                        <span class="uq-item-sub">{item.subtitle}</span>
                      </span>
                      {item.type === 'run' && item.status ? (
                        <span class={`uq-run-status ${item.status}`}><i />{item.status}</span>
                      ) : item.meta ? (
                        <span class="uq-item-meta mono">{item.meta}</span>
                      ) : null}
                      {index === active ? <CornerDownLeft class="uq-enter" size={13} /> : <ArrowUpRight class="uq-item-open" size={13} />}
                    </a>
                  );
                })}
              </div>
            );
          })}
        </div>

        <footer class="uq-foot">
          <span class="uq-hints">
            <span><kbd>↑</kbd><kbd>↓</kbd> navigate</span>
            <span><kbd>↵</kbd> open</span>
            <span><kbd>esc</kbd> clear</span>
            <span class="uq-hint-k"><kbd>⌘</kbd><kbd>K</kbd> focus</span>
          </span>
          <span class="mono uq-count">{flat.length > 0 ? `${flat.length} ${flat.length === 1 ? 'result' : 'results'}` : 'Type to search'}</span>
        </footer>
      </div>
    </div>
  );
}
