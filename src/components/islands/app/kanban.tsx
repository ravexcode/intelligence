import type { TargetedDragEvent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Bot, CalendarClock, Link2, MessageSquare, Pencil, Radio, Trash2, UserRound } from 'lucide-preact';
import type { AppI18n, LangProps } from '../../../i18n/app';
import {
  api,
  type Agent,
  type ApiError,
  type Board,
  type Card,
  type CardComment,
  type CardInput,
  type CardLink,
  type CardLinkType,
  type CardPriority,
  type Member,
} from '../../../lib/api';
import { openEventStream, type StreamStatus } from '../../../lib/stream';
import {
  BackLink,
  Empty,
  ErrorNote,
  Field,
  LoadState,
  LoadStatus,
  PageHead,
  WithWorkspace,
  formatDate,
  useAction,
  useLoad,
  type Ready,
} from './ui';

export const PRIORITIES: { value: CardPriority; label: string }[] = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'URGENT', label: 'Urgent' },
];

export const LINK_TYPES: { value: CardLinkType; label: string }[] = [
  { value: 'issue', label: 'Issue' },
  { value: 'pull_request', label: 'Pull request' },
  { value: 'run', label: 'Run' },
  { value: 'branch', label: 'Branch' },
  { value: 'url', label: 'Link' },
];

/** Without the live stream the board refreshes this often. */
const POLL_MS = 20_000;

/** Cards of a column in board order. */
export const cardsOf = (board: Board, columnId: string) =>
  board.cards.filter((card) => card.columnId === columnId).sort((a, b) => a.position - b.position);

/**
 * Index the server expects for a drop: the position among the target column's
 * cards without the dragged one. `before` is the card it was dropped on, or
 * null for the end of the column.
 */
export function dropIndex(board: Board, cardId: string, columnId: string, before: string | null): number {
  const others = cardsOf(board, columnId).filter((item) => item.id !== cardId);
  const index = before ? others.findIndex((item) => item.id === before) : -1;
  return index === -1 ? others.length : index;
}

/** "a, b , a" becomes ["a", "b"]: trimmed, unique, at most 20 of 40 characters. */
export function parseLabels(text: string): string[] {
  return [...new Set(text.split(',').map((label) => label.trim().slice(0, 40)).filter(Boolean))].slice(0, 20);
}

/** A date input value (YYYY-MM-DD) as an instant at local noon, so no time zone moves the day. */
export const dueFromInput = (value: string) => (value ? new Date(`${value}T12:00:00`).toISOString() : null);

export function dueToInput(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isOverdue(value: string | null | undefined, now = new Date()): boolean {
  if (!value) return false;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return new Date(value) < today;
}

function BoardList({ i18n, workspace }: Ready) {
  const { t, l } = i18n;
  const canEdit = workspace.role !== 'VIEWER';
  const [name, setName] = useState('');
  const state = useLoad(() => api.boards(workspace.id).then(({ data }) => data), [workspace.id]);
  const create = useAction(i18n);
  return (
    <>
      <PageHead title={t('Kanban board')} sub={t('Boards shared by people and agents, linked to issues and pull requests.')} />
      {canEdit && (
        <form
          class="ap-inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim() || create.busy) return;
            void create.run(async () => {
              const board = await api.createBoard(workspace.id, name.trim());
              window.location.assign(l(`/dashboard/kanban?id=${board.id}`));
            });
          }}
        >
          <Field t={t} id="board-name" label={t('New board name')}>
            <input id="board-name" class="input" required maxLength={100} value={name} disabled={create.busy} onInput={(event) => setName(event.currentTarget.value)} />
          </Field>
          <button class="btn btn-accent" disabled={create.busy}>
            {t('Create board')}
          </button>
          {create.error && <ErrorNote i18n={i18n} error={create.error} />}
        </form>
      )}
      <LoadStatus i18n={i18n} state={state} />
      {state.data?.length === 0 && (
        <Empty title={t('No boards yet')}>
          <p>
            {canEdit
              ? t('Name the first one above. It starts with Backlog, To do, In progress, Review and Done.')
              : t('A workspace editor can create the first board.')}
          </p>
        </Empty>
      )}
      {state.data && state.data.length > 0 && (
        <ul class="ap-cards">
          {state.data.map((board) => (
            <li key={board.id} class="ap-card-link">
              <h3>
                <a href={l(`/dashboard/kanban?id=${board.id}`)}>{board.name}</a>
              </h3>
              {board.description && <p>{board.description}</p>}
              <div class="ap-pills">
                <span class="ap-pill">{board.cardCount === 1 ? t('1 card') : t('{count} cards', { count: board.cardCount })}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

type Notice = { tone: 'ok' | 'error'; text: string };
type People = { members: Member[]; agents: Agent[] };

function assigneeOf(card: Card, people: People | undefined): { kind: 'person' | 'agent'; name: string } | null {
  if (card.assigneeAgentId) {
    return { kind: 'agent', name: people?.agents.find((agent) => agent.id === card.assigneeAgentId)?.name ?? '…' };
  }
  if (card.assigneeUserId) {
    const member = people?.members.find((item) => item.id === card.assigneeUserId);
    return { kind: 'person', name: member?.name || member?.email || '…' };
  }
  return null;
}

function CardItem({
  i18n,
  board,
  card,
  people,
  canEdit,
  busy,
  dragging,
  dropBefore,
  onOpen,
  onMove,
  drag,
}: {
  i18n: AppI18n;
  board: Board;
  card: Card;
  people: People | undefined;
  canEdit: boolean;
  busy: boolean;
  dragging: boolean;
  dropBefore: boolean;
  onOpen: () => void;
  onMove: (columnId: string) => void;
  drag: {
    start: (event: TargetedDragEvent<HTMLElement>) => void;
    end: () => void;
    over: (event: TargetedDragEvent<HTMLElement>) => void;
    drop: (event: TargetedDragEvent<HTMLElement>) => void;
  };
}) {
  const { t, lang } = i18n;
  const priority = PRIORITIES.find((item) => item.value === card.priority);
  const assignee = assigneeOf(card, people);
  const links = card.links ?? [];
  const overdue = isOverdue(card.dueAt);
  return (
    <li
      class={`kb-card${dragging ? ' dragging' : ''}${dropBefore ? ' drop-before' : ''}`}
      draggable={canEdit && !busy}
      onDragStart={drag.start}
      onDragEnd={drag.end}
      onDragOver={drag.over}
      onDrop={drag.drop}
    >
      <div class="kb-card-head">
        <h3>{card.title}</h3>
        <button
          type="button"
          class="ap-icon-btn"
          aria-label={canEdit ? t('Edit {name}', { name: card.title }) : t('Open {name}', { name: card.title })}
          onClick={onOpen}
        >
          <Pencil size={15} />
        </button>
      </div>
      {card.description && <p>{card.description}</p>}
      <div class="ap-pills">
        <span class={`ap-pill kb-${card.priority.toLowerCase()}`}>{priority ? t(priority.label) : card.priority}</span>
        {card.labels.map((label) => (
          <span key={label} class="ap-pill">
            {label}
          </span>
        ))}
      </div>
      {(assignee || card.dueAt || links.length > 0 || (card.commentCount ?? 0) > 0) && (
        <ul class="kb-meta">
          {assignee && (
            <li>
              {assignee.kind === 'agent' ? <Bot size={14} aria-hidden="true" /> : <UserRound size={14} aria-hidden="true" />}
              <span class="sr-only">{assignee.kind === 'agent' ? t('Assigned to agent') : t('Assigned to')}</span>
              {assignee.name}
            </li>
          )}
          {card.dueAt && (
            <li class={overdue ? 'kb-overdue' : undefined}>
              <CalendarClock size={14} aria-hidden="true" />
              {overdue
                ? t('Overdue since {date}', { date: new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(card.dueAt)) })
                : t('Due {date}', { date: new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(card.dueAt)) })}
            </li>
          )}
          {(card.commentCount ?? 0) > 0 && (
            <li>
              <MessageSquare size={14} aria-hidden="true" />
              {card.commentCount === 1 ? t('1 comment') : t('{count} comments', { count: card.commentCount ?? 0 })}
            </li>
          )}
          {links.length > 0 && (
            <li>
              <Link2 size={14} aria-hidden="true" />
              {links.length === 1 ? t('1 link') : t('{count} links', { count: links.length })}
            </li>
          )}
        </ul>
      )}
      {canEdit && (
        <label class="kb-move">
          <span class="sr-only">{t('Move {name} to…', { name: card.title })}</span>
          <select class="select" value="" disabled={busy} onChange={(event) => onMove(event.currentTarget.value)}>
            <option value="">{t('Move to…')}</option>
            {board.columns
              .filter((column) => column.id !== card.columnId)
              .map((column) => (
                <option key={column.id} value={column.id}>
                  {column.name}
                </option>
              ))}
          </select>
        </label>
      )}
    </li>
  );
}

function Comments({ i18n, boardId, card, people, canEdit, onAdded }: { i18n: AppI18n; boardId: string; card: Card; people: People | undefined; canEdit: boolean; onAdded: () => void }) {
  const { t, lang } = i18n;
  const state = useLoad(() => api.comments(boardId, card.id).then(({ data }) => data), [boardId, card.id, card.commentCount]);
  const add = useAction(i18n);
  const [body, setBody] = useState('');
  const author = (comment: CardComment) => {
    if (comment.authorType === 'AGENT') return people?.agents.find((agent) => agent.id === comment.authorId)?.name ?? t('An agent');
    const member = people?.members.find((item) => item.id === comment.authorId);
    return member?.name || member?.email || t('A former member');
  };
  return (
    <section class="kb-comments" aria-labelledby="kb-comments">
      <h3 id="kb-comments" class="ap-kicker">
        {t('Comments')}
      </h3>
      <LoadState i18n={i18n} state={state}>
        {(comments) =>
          comments.length === 0 ? (
            <p class="ap-none">{t('No comments yet.')}</p>
          ) : (
            <ol class="kb-comment-list">
              {comments.map((comment) => (
                <li key={comment.id}>
                  <p class="kb-comment-head">
                    {comment.authorType === 'AGENT' && <Bot size={14} aria-hidden="true" />}
                    <strong>{author(comment)}</strong>
                    <span class="ap-hint">{formatDate(comment.createdAt, lang)}</span>
                  </p>
                  <p class="kb-comment-body">{comment.body}</p>
                </li>
              ))}
            </ol>
          )
        }
      </LoadState>
      {canEdit && (
        <form
          class="ap-form single"
          onSubmit={(event) => {
            event.preventDefault();
            if (add.busy || !body.trim()) return;
            void add
              .run(async () => {
                await api.addComment(boardId, card.id, body.trim());
                await state.reload();
              })
              .then((ok) => {
                if (!ok) return;
                setBody('');
                onAdded();
              });
          }}
        >
          <Field t={t} id="kb-comment" label={t('Add a comment')}>
            <textarea id="kb-comment" class="textarea" rows={2} maxLength={10_000} value={body} disabled={add.busy} onInput={(event) => setBody(event.currentTarget.value)} />
          </Field>
          {add.error && <ErrorNote i18n={i18n} error={add.error} />}
          <button class="btn btn-ghost btn-sm" disabled={add.busy || !body.trim()}>
            {add.busy ? t('Posting…') : t('Post comment')}
          </button>
        </form>
      )}
    </section>
  );
}

function LinksEditor({ i18n, links, onChange, disabled }: { i18n: AppI18n; links: CardLink[]; onChange: (links: CardLink[]) => void; disabled: boolean }) {
  const { t } = i18n;
  const [type, setType] = useState<CardLinkType>('issue');
  const [url, setUrl] = useState('');
  const [label, setLabel] = useState('');
  const typeLabel = (value: CardLinkType) => t(LINK_TYPES.find((item) => item.value === value)?.label ?? value);
  const add = () => {
    const value = url.trim();
    if (!/^https?:\/\/\S+$/i.test(value) || links.length >= 30) return;
    onChange([...links, { type, url: value, ...(label.trim() ? { label: label.trim() } : {}) }]);
    setUrl('');
    setLabel('');
  };
  return (
    <fieldset class="kb-links" disabled={disabled}>
      <legend class="label">{t('Links')}</legend>
      {links.length === 0 && <p class="ap-hint">{t('Link issues, pull requests, runs or branches.')}</p>}
      {links.length > 0 && (
        <ul>
          {links.map((link, index) => (
            <li key={`${link.url}-${index}`}>
              <span class="ap-pill">{typeLabel(link.type)}</span>
              <a href={link.url} target="_blank" rel="noopener noreferrer">
                {link.label || link.url}
              </a>
              <button type="button" class="ap-icon-btn" aria-label={t('Remove link {name}', { name: link.label || link.url })} onClick={() => onChange(links.filter((_, i) => i !== index))}>
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div class="kb-link-add">
        <label>
          <span class="sr-only">{t('Link type')}</span>
          <select class="select" value={type} onChange={(event) => setType(event.currentTarget.value as CardLinkType)}>
            {LINK_TYPES.map((item) => (
              <option key={item.value} value={item.value}>
                {t(item.label)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span class="sr-only">{t('Link URL')}</span>
          <input class="input" type="url" placeholder="https://" maxLength={2000} value={url} onInput={(event) => setUrl(event.currentTarget.value)} />
        </label>
        <label>
          <span class="sr-only">{t('Link text (optional)')}</span>
          <input class="input" placeholder={t('Text (optional)')} maxLength={200} value={label} onInput={(event) => setLabel(event.currentTarget.value)} />
        </label>
        <button type="button" class="btn btn-ghost btn-sm" disabled={!/^https?:\/\/\S+$/i.test(url.trim())} onClick={add}>
          {t('Add link')}
        </button>
      </div>
    </fieldset>
  );
}

/**
 * Full card editor. The version the person started from is kept: when the
 * live board shows a newer one, they are told before saving, and saving
 * sends the old version so the server rejects it instead of overwriting.
 */
function CardDialog({
  i18n,
  board,
  card,
  people,
  canEdit,
  onClose,
  onSaved,
  onStale,
}: {
  i18n: AppI18n;
  board: Board;
  card: Card;
  people: People | undefined;
  canEdit: boolean;
  onClose: () => void;
  onSaved: (text: string) => Promise<void>;
  onStale: () => void;
}) {
  const { t } = i18n;
  const dialog = useRef<HTMLDialogElement>(null);
  const [base, setBase] = useState(card);
  const [links, setLinks] = useState<CardLink[]>(card.links ?? []);
  const save = useAction(i18n);
  // Set when the server rejected a save because the card had changed.
  const [stale, setStale] = useState(false);
  const changed = card.version !== base.version;
  useEffect(() => dialog.current?.showModal(), []);

  const loadLatest = () => {
    setBase(card);
    setLinks(card.links ?? []);
    setStale(false);
  };

  const assigneeValue = base.assigneeAgentId ? `agent:${base.assigneeAgentId}` : base.assigneeUserId ? `user:${base.assigneeUserId}` : '';

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (save.busy) return;
    const values = new FormData(event.currentTarget as HTMLFormElement);
    const text = (name: string) => String(values.get(name) ?? '');
    const [kind, id] = text('assignee').split(':');
    const body: CardInput = {
      title: text('title').trim(),
      description: text('description').trim() || null,
      priority: text('priority') as CardPriority,
      dueAt: dueFromInput(text('dueAt')),
      labels: parseLabels(text('labels')),
      assigneeUserId: kind === 'user' && id ? id : null,
      assigneeAgentId: kind === 'agent' && id ? id : null,
      links,
    };
    if (!body.title) return;
    void save.run(async () => {
      try {
        await api.updateCard(board.id, card.id, base.version, body);
      } catch (error) {
        if ((error as ApiError).code === 'CARD_CONFLICT') {
          setStale(true);
          onStale(); // Fetch the newer card so "Load latest" has it.
        }
        throw error;
      }
      dialog.current?.close();
      await onSaved(t('Card saved.'));
    });
  };

  return (
    <dialog ref={dialog} class="ap-dialog kb-dialog" aria-labelledby="kb-dialog-title" onClose={onClose}>
      <div class="kb-dialog-head">
        <h2 id="kb-dialog-title">{canEdit ? t('Edit card') : base.title}</h2>
        <button type="button" class="btn btn-quiet btn-sm" onClick={() => dialog.current?.close()}>
          {t('Close')}
        </button>
      </div>
      {(changed || stale) && (
        <div class="ap-error kb-conflict" role="alert">
          <span>
            {card.updatedByType === 'AGENT'
              ? t('An agent changed this card while you had it open.')
              : t('Someone else changed this card while you had it open.')}{' '}
            {canEdit && t('Load the latest version before saving. Your unsaved edits will be replaced.')}
          </span>
          <button type="button" class="btn btn-ghost btn-sm" onClick={loadLatest}>
            {t('Load latest')}
          </button>
        </div>
      )}
      <form key={`${base.id}-${base.version}`} class="ap-form" onSubmit={submit}>
        <div class="ap-wide">
          <Field t={t} id="kb-title" label={t('Title')}>
            <input id="kb-title" name="title" class="input" required maxLength={200} defaultValue={base.title} disabled={!canEdit || save.busy} />
          </Field>
        </div>
        <div class="ap-wide">
          <Field t={t} id="kb-desc" label={t('Description (optional)')}>
            <textarea id="kb-desc" name="description" class="textarea" rows={4} maxLength={20_000} defaultValue={base.description ?? ''} disabled={!canEdit || save.busy} />
          </Field>
        </div>
        <Field t={t} id="kb-prio" label={t('Priority')}>
          <select id="kb-prio" name="priority" class="select" disabled={!canEdit || save.busy}>
            {PRIORITIES.map((item) => (
              <option key={item.value} value={item.value} selected={item.value === base.priority}>
                {t(item.label)}
              </option>
            ))}
          </select>
        </Field>
        <Field t={t} id="kb-due" label={t('Due date (optional)')}>
          <input id="kb-due" name="dueAt" type="date" class="input" defaultValue={dueToInput(base.dueAt)} disabled={!canEdit || save.busy} />
        </Field>
        <Field t={t} id="kb-assignee" label={t('Assignee')}>
          <select id="kb-assignee" name="assignee" class="select" disabled={!canEdit || save.busy}>
            <option value="" selected={assigneeValue === ''}>
              {t('Nobody')}
            </option>
            {people && people.members.length > 0 && (
              <optgroup label={t('People')}>
                {people.members.map((member) => (
                  <option key={member.id} value={`user:${member.id}`} selected={assigneeValue === `user:${member.id}`}>
                    {member.name || member.email}
                  </option>
                ))}
              </optgroup>
            )}
            {people && people.agents.length > 0 && (
              <optgroup label={t('Agents')}>
                {people.agents.map((agent) => (
                  <option key={agent.id} value={`agent:${agent.id}`} selected={assigneeValue === `agent:${agent.id}`}>
                    {agent.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </Field>
        <Field t={t} id="kb-labels" label={t('Labels (comma separated)')}>
          <input id="kb-labels" name="labels" class="input" maxLength={900} defaultValue={base.labels.join(', ')} disabled={!canEdit || save.busy} />
        </Field>
        <div class="ap-wide">
          <LinksEditor i18n={i18n} links={links} onChange={setLinks} disabled={!canEdit || save.busy} />
        </div>
        {save.error && !stale && <ErrorNote i18n={i18n} error={save.error} />}
        {canEdit && (
          <div class="ap-actions ap-wide">
            <button class="btn btn-accent" disabled={save.busy}>
              {save.busy ? t('Saving…') : t('Save card')}
            </button>
            <a class="btn btn-ghost" href={i18n.l(`/dashboard/coder?board=${board.id}&card=${card.id}`)}>
              {t('Send to the Coder')}
            </a>
          </div>
        )}
      </form>
      <Comments i18n={i18n} boardId={board.id} card={card} people={people} canEdit={canEdit} onAdded={onStale} />
    </dialog>
  );
}

function AddCard({ i18n, board, onAdded }: { i18n: AppI18n; board: Board; onAdded: () => Promise<void> }) {
  const { t } = i18n;
  const add = useAction(i18n);
  const [column, setColumn] = useState(board.columns[0]?.id ?? '');
  return (
    <form
      class="ap-inline-form kb-add"
      onSubmit={(event) => {
        event.preventDefault();
        if (add.busy) return;
        const form = event.currentTarget as HTMLFormElement;
        const values = new FormData(form);
        const title = String(values.get('title') ?? '').trim();
        if (!title) return;
        void add
          .run(async () => {
            await api.createCard(board.id, { title, columnId: column, priority: String(values.get('priority')) as CardPriority });
            await onAdded();
          })
          .then((ok) => ok && form.reset());
      }}
    >
      <Field t={t} id="card-title" label={t('New card')}>
        <input id="card-title" name="title" class="input" required maxLength={200} disabled={add.busy} />
      </Field>
      <Field t={t} id="card-column" label={t('Column')}>
        <select id="card-column" class="select" value={column} disabled={add.busy} onChange={(event) => setColumn(event.currentTarget.value)}>
          {board.columns.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </Field>
      <Field t={t} id="card-priority" label={t('Priority')}>
        <select id="card-priority" name="priority" class="select" disabled={add.busy}>
          {PRIORITIES.map((item) => (
            <option key={item.value} value={item.value} selected={item.value === 'MEDIUM'}>
              {t(item.label)}
            </option>
          ))}
        </select>
      </Field>
      <button class="btn btn-accent" disabled={add.busy}>
        {t('Add card')}
      </button>
      {add.error && <ErrorNote i18n={i18n} error={add.error} />}
    </form>
  );
}

function LiveBadge({ i18n, status }: { i18n: AppI18n; status: StreamStatus }) {
  const { t } = i18n;
  const text =
    status === 'live'
      ? t('Live: changes appear as they happen')
      : status === 'stopped'
        ? t('Live updates are off. The board refreshes every 20 seconds.')
        : status === 'reconnecting'
          ? t('Reconnecting to live updates…')
          : t('Connecting to live updates…');
  return (
    <p class={`kb-live ${status}`} role="status">
      <Radio size={14} aria-hidden="true" /> {text}
    </p>
  );
}

function BoardView({ i18n, workspace, id }: Ready & { id: string }) {
  const { t, l } = i18n;
  const canEdit = workspace.role !== 'VIEWER';
  const [live, setLive] = useState<StreamStatus>('connecting');
  const state = useLoad(() => api.board(id), [id], live === 'live' ? 0 : POLL_MS);
  const people = useLoad(async (): Promise<People> => {
    const [members, agents] = await Promise.all([api.members(workspace.id), api.agents(workspace.id)]);
    return { members: members.data, agents: agents.data };
  }, [workspace.id]);
  const [shown, setShown] = useState('');
  const [notice, setNotice] = useState<Notice>();
  const [open, setOpen] = useState('');
  const [dragging, setDragging] = useState('');
  const [over, setOver] = useState<{ column: string; before: string | null }>();
  const action = useAction(i18n);

  // One stream per board, opened after the first load so it resumes from its last event.
  const lastSeq = useRef(0);
  lastSeq.current = state.data?.lastEventSeq ?? lastSeq.current;
  const loaded = state.data !== undefined;
  useEffect(() => {
    if (!loaded) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const close = openEventStream(api.boardStreamPath(id), {
      lastEventId: lastSeq.current,
      // A burst of events (a move renumbers a column) becomes one reload.
      onEvent: () => {
        clearTimeout(timer);
        timer = setTimeout(() => void state.reload(), 250);
      },
      onStatus: setLive,
    });
    return () => {
      clearTimeout(timer);
      close();
    };
  }, [id, loaded]);

  /** On a conflict the board reloads, so the person sees what changed before trying again. */
  const perform = async (task: () => Promise<unknown>, done: string) => {
    if (action.busy) return;
    setNotice({ tone: 'ok', text: '' });
    const ok = await action.run(task);
    await state.reload();
    if (ok) setNotice({ tone: 'ok', text: done });
  };
  useEffect(() => {
    if (action.reason === undefined) return;
    const conflict = (action.reason as ApiError).code === 'CARD_CONFLICT';
    setNotice({ tone: 'error', text: conflict ? t('This card changed. Review it and try again.') : action.error });
  }, [action.reason]);

  const move = (board: Board, card: Card, columnId: string, position: number) => {
    const target = board.columns.find((column) => column.id === columnId)?.name ?? '';
    void perform(() => api.moveCard(board.id, card.id, { columnId, position, version: card.version }), t('Moved to {column}.', { column: target }));
  };

  const dropOn = (board: Board, columnId: string, before: string | null) => {
    const card = board.cards.find((item) => item.id === dragging);
    setDragging('');
    setOver(undefined);
    if (!card) return;
    const position = dropIndex(board, card.id, columnId, before);
    const current = cardsOf(board, card.columnId).findIndex((item) => item.id === card.id);
    if (columnId === card.columnId && position === current) return;
    move(board, card, columnId, position);
  };

  return (
    <>
      <BackLink href={l('/dashboard/kanban')}>{t('All boards')}</BackLink>
      <LoadState i18n={i18n} state={state}>
        {(board) => {
          const current = board.columns.find((column) => column.id === shown) ?? board.columns[0];
          const opened = board.cards.find((card) => card.id === open);
          return (
            <>
              <PageHead title={board.name} {...(board.description ? { sub: board.description } : {})} />
              <LiveBadge i18n={i18n} status={live} />
              {canEdit && <AddCard i18n={i18n} board={board} onAdded={state.reload} />}
              <p class={notice?.tone === 'error' ? 'ap-field-error' : 'ap-hint'} role="status">
                {notice?.text}
              </p>
              {canEdit && <p class="ap-hint kb-drag-hint">{t('Drag cards between columns, or use “Move to…” on each card.')}</p>}
              {/* On narrow screens one column shows at a time; the selector works everywhere. */}
              <div class="kb-picker">
                <Field t={t} id="kb-column" label={t('Show column')}>
                  <select id="kb-column" class="select" value={current?.id} onChange={(event) => setShown(event.currentTarget.value)}>
                    {board.columns.map((column) => (
                      <option key={column.id} value={column.id}>
                        {column.name} ({cardsOf(board, column.id).length})
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <div class="kb-board">
                {board.columns.map((column) => {
                  const cards = cardsOf(board, column.id);
                  return (
                    <section
                      key={column.id}
                      class={`kb-column${column.id === current?.id ? ' shown' : ''}${over?.column === column.id ? ' drop' : ''}`}
                      aria-labelledby={`col-${column.id}`}
                      onDragOver={(event) => {
                        if (!dragging) return;
                        event.preventDefault();
                        if (over?.column !== column.id || over.before !== null) setOver({ column: column.id, before: null });
                      }}
                      onDragLeave={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(undefined);
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        dropOn(board, column.id, null);
                      }}
                    >
                      <h2 id={`col-${column.id}`}>
                        {column.name} <span class="ap-hint">{cards.length}</span>
                      </h2>
                      {cards.length === 0 ? (
                        <p class="ap-none">{t('No cards')}</p>
                      ) : (
                        <ul class="kb-cards">
                          {cards.map((card) => (
                            <CardItem
                              key={card.id}
                              i18n={i18n}
                              board={board}
                              card={card}
                              people={people.data}
                              canEdit={canEdit}
                              busy={action.busy}
                              dragging={dragging === card.id}
                              dropBefore={over?.before === card.id}
                              onOpen={() => setOpen(card.id)}
                              onMove={(columnId) => columnId && columnId !== card.columnId && move(board, card, columnId, cardsOf(board, columnId).length)}
                              drag={{
                                start: (event) => {
                                  event.dataTransfer?.setData('text/plain', card.id);
                                  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
                                  setDragging(card.id);
                                },
                                end: () => {
                                  setDragging('');
                                  setOver(undefined);
                                },
                                over: (event) => {
                                  if (!dragging || dragging === card.id) return;
                                  event.preventDefault();
                                  event.stopPropagation();
                                  if (over?.before !== card.id) setOver({ column: column.id, before: card.id });
                                },
                                drop: (event) => {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  dropOn(board, column.id, dragging === card.id ? null : card.id);
                                },
                              }}
                            />
                          ))}
                        </ul>
                      )}
                    </section>
                  );
                })}
              </div>
              {opened && (
                <CardDialog
                  key={opened.id}
                  i18n={i18n}
                  board={board}
                  card={opened}
                  people={people.data}
                  canEdit={canEdit}
                  onClose={() => setOpen('')}
                  onStale={() => void state.reload()}
                  onSaved={async (text) => {
                    setNotice({ tone: 'ok', text });
                    await state.reload();
                  }}
                />
              )}
            </>
          );
        }}
      </LoadState>
    </>
  );
}

export default function KanbanView({ lang }: LangProps) {
  return (
    <WithWorkspace lang={lang}>
      {(ready) => {
        const id = new URLSearchParams(window.location.search).get('id');
        return id ? <BoardView {...ready} id={id} /> : <BoardList {...ready} />;
      }}
    </WithWorkspace>
  );
}
