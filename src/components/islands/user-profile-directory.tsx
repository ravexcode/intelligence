import { useEffect, useMemo, useState } from 'preact/hooks';
import {
  AtSign,
  Building2,
  ChevronRight,
  Filter,
  LayoutGrid,
  List,
  Mail,
  MapPin,
  Search,
  User,
  UserRound,
  X,
} from 'lucide-preact';
import { profiles } from '../../data/site';

type Status = 'active' | 'away' | 'inactive';

const groups = [
  { id: 'name', label: 'Name', icon: User, values: [...new Set(profiles.map((p) => p.name))] },
  { id: 'email', label: 'Email addresses', icon: AtSign, values: [...new Set(profiles.map((p) => p.email.split('@')[1]).filter(Boolean).map((domain) => `@${domain}`))] },
  { id: 'status', label: 'Status', icon: UserRound, values: [...new Set(profiles.map((p) => p.status))] },
  { id: 'company', label: 'Company', icon: Building2, values: [...new Set(profiles.map((p) => p.team))] },
  { id: 'job', label: 'Job title', icon: UserRound, values: [...new Set(profiles.map((p) => p.role))] },
];

export default function UserProfileDirectory() {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [attrQuery, setAttrQuery] = useState('');
  const [expanded, setExpanded] = useState<string | null>('status');
  const [status, setStatus] = useState<Status | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [emailDomain, setEmailDomain] = useState<string | null>(null);
  const [company, setCompany] = useState<string | null>(null);
  const [view, setView] = useState<'grid' | 'list'>('grid');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return profiles.filter((p) => {
      if (status && p.status !== status) return false;
      if (role && p.role !== role) return false;
      if (name && !p.name.toLowerCase().startsWith(name.toLowerCase())) return false;
      if (emailDomain && !p.email.toLowerCase().endsWith(emailDomain.toLowerCase())) return false;
      if (company && p.team !== company) return false;
      if (!q) return true;
      return [p.name, p.handle, p.email, p.team, p.role, p.location].some((v) => v.toLowerCase().includes(q));
    });
  }, [query, status, role, name, emailDomain, company]);

  const activeCount = [status, role, name, emailDomain, company].filter(Boolean).length;
  const clear = () => {
    setStatus(null);
    setRole(null);
    setName(null);
    setEmailDomain(null);
    setCompany(null);
    setQuery('');
  };

  const isSelected = (id: string, value: string) =>
    id === 'status' ? status === value : id === 'job' ? role === value : id === 'name' ? name === value : id === 'email' ? emailDomain === value : id === 'company' ? company === value : false;

  const pick = (id: string, value: string, selected: boolean) => {
    const next = selected ? null : value;
    if (id === 'status') setStatus(next as Status | null);
    else if (id === 'job') setRole(next);
    else if (id === 'name') setName(next);
    else if (id === 'email') setEmailDomain(next);
    else if (id === 'company') setCompany(next);
  };

  const activeChips = [
    ...(name ? [{ label: `Name: ${name}`, clear: () => setName(null) }] : []),
    ...(emailDomain ? [{ label: `Email: ${emailDomain}`, clear: () => setEmailDomain(null) }] : []),
    ...(status ? [{ label: `Status: ${status}`, clear: () => setStatus(null) }] : []),
    ...(company ? [{ label: `Company: ${company}`, clear: () => setCompany(null) }] : []),
    ...(role ? [{ label: `Job: ${role}`, clear: () => setRole(null) }] : []),
  ];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div class="upd">
      <div class="upd-toolbar">
        <label class="upd-search">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search people, teams, emails…"
            value={query}
            onInput={(e) => setQuery(e.currentTarget.value)}
            aria-label="Search people"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Clear search">
              <X size={14} />
            </button>
          )}
        </label>
        <div class="upd-tools">
          <div class="upd-view" role="group" aria-label="View mode">
            <button type="button" class={view === 'grid' ? 'on' : ''} onClick={() => setView('grid')} aria-label="Grid view" aria-pressed={view === 'grid'}><LayoutGrid size={15} /></button>
            <button type="button" class={view === 'list' ? 'on' : ''} onClick={() => setView('list')} aria-label="List view" aria-pressed={view === 'list'}><List size={15} /></button>
          </div>
          <button type="button" class="upd-filter-btn" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            <Filter size={16} /> Filters
            {activeCount > 0 && <span class="upd-count">{activeCount}</span>}
          </button>
        </div>
      </div>

      {activeCount > 0 && (
        <div class="upd-active">
          {activeChips.map((c) => (
            <button type="button" class="chip chip-accent" onClick={c.clear}>{c.label} <X size={11} /></button>
          ))}
          <button type="button" class="upd-clear" onClick={clear}>Clear all</button>
        </div>
      )}

      <div class={`upd-layout ${open ? 'with-drawer' : ''}`}>
        {open && (
          <aside class="upd-drawer" aria-label="Filters">
            <div class="upd-drawer-head">
              <h3>Filters</h3>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close filters"><X size={18} /></button>
            </div>
            <label class="upd-attr-search">
              <Search size={14} />
              <input
                placeholder="Search attributes…"
                value={attrQuery}
                onInput={(e) => setAttrQuery(e.currentTarget.value)}
              />
            </label>
            <p class="upd-group-label">User attributes</p>
            <div class="upd-groups">
              {groups
                .filter((g) => g.label.toLowerCase().includes(attrQuery.toLowerCase()))
                .map((g) => {
                  const Icon = g.icon;
                  const isOpen = expanded === g.id;
                  return (
                    <div class={`upd-group ${isOpen ? 'open' : ''}`} key={g.id}>
                      <button type="button" class="upd-group-head" aria-expanded={isOpen} onClick={() => setExpanded(isOpen ? null : g.id)}>
                        <Icon size={16} />
                        <span>{g.label}</span>
                        {isOpen && g.values.some((v) => isSelected(g.id, v)) && <span class="upd-badge">{[...g.values].filter((v) => isSelected(g.id, v)).length}</span>}
                        <ChevronRight size={14} class="upd-chev" />
                      </button>
                      {isOpen && g.values.length > 0 && (
                        <div class="upd-values">
                          {g.values.map((v) => {
                            const selected = isSelected(g.id, v);
                            return (
                              <button
                                type="button"
                                key={v}
                                class={`upd-value ${selected ? 'on' : ''}`}
                                aria-pressed={selected}
                                onClick={() => pick(g.id, v, selected)}
                              >
                                <span class={`upd-check ${selected ? 'on' : ''}`} />
                                {v}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {isOpen && g.values.length === 0 && <p class="upd-empty-attr">No values yet.</p>}
                    </div>
                  );
                })}
            </div>
            <div class="upd-drawer-foot">
              <button type="button" class="btn btn-quiet btn-sm" onClick={clear}>Reset</button>
              <button type="button" class="btn btn-primary btn-sm" onClick={() => setOpen(false)}>Show {filtered.length} results</button>
            </div>
          </aside>
        )}

        <div class={`upd-results ${view}`}>
          <div class="upd-results-head">
            <p><strong>{filtered.length}</strong> people {query && <>matching “{query}”</>}</p>
            <span class="mono">workspace</span>
          </div>

          {filtered.length === 0 ? (
            <div class="upd-empty">
              <span class="upd-empty-ico"><Search size={22} /></span>
              <h3>{profiles.length === 0 ? 'No hay personas en este workspace' : 'No hay personas que coincidan'}</h3>
              <p>{profiles.length === 0 ? 'Las personas aparecerán aquí cuando se agreguen al workspace.' : 'Prueba con otro nombre, equipo o estado.'}</p>
              {profiles.length > 0 && <button type="button" class="btn btn-ghost btn-sm" onClick={clear}>Limpiar filtros</button>}
            </div>
          ) : (
            filtered.map((p) => (
              <a class="upd-card" href="/user/profile" key={p.handle}>
                <span class="upd-card-avatar">
                  {p.name.split(' ').map((n) => n[0]).join('')}
                  <i class={`upd-status ${p.status}`} />
                </span>
                <span class="upd-card-meta">
                  <span class="upd-name">{p.name}</span>
                  <span class="upd-handle mono">@{p.handle}</span>
                  <span class="upd-sub"><Mail size={11} /> {p.email}</span>
                  <span class="upd-sub"><MapPin size={11} /> {p.location}</span>
                </span>
                <span class="upd-card-side">
                  <span class="chip">{p.role}</span>
                  <span class="mono upd-team">{p.team}</span>
                </span>
              </a>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
