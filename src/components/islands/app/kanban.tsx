import { useEffect, useState } from 'preact/hooks';
import { Pencil } from 'lucide-preact';
import type { AppI18n, LangProps } from '../../../i18n/app';
import { api, type ApiError, type Board, type Card, type CardPriority } from '../../../lib/api';
import {
  BackLink,
  Empty,
  ErrorNote,
  Field,
  LoadState,
  LoadStatus,
  PageHead,
  WithWorkspace,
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

/** Cards of a column in board order. */
export const cardsOf = (board: Board, columnId: string) =>
  board.cards.filter((card) => card.columnId === columnId).sort((a, b) => a.position - b.position);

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

function CardItem({
  i18n,
  board,
  card,
  canEdit,
  onChange,
  notify,
}: {
  i18n: AppI18n;
  board: Board;
  card: Card;
  canEdit: boolean;
  onChange: () => Promise<void>;
  notify: (notice: Notice) => void;
}) {
  const { t } = i18n;
  const [editing, setEditing] = useState(false);
  const action = useAction(i18n);
  const priority = PRIORITIES.find((item) => item.value === card.priority);

  /** On a conflict the board reloads, so the person sees what changed before trying again. */
  const handle = async (task: () => Promise<unknown>, done: string) => {
    if (action.busy) return false;
    notify({ tone: 'ok', text: '' });
    const ok = await action.run(task);
    if (ok) {
      notify({ tone: 'ok', text: done });
      await onChange();
      return true;
    }
    return false;
  };
  const conflict = (action.reason as ApiError | undefined)?.code === 'CARD_CONFLICT';
  useEffect(() => {
    if (!conflict) return;
    notify({ tone: 'error', text: t('This card changed. Review it and try again.') });
    setEditing(false);
    void onChange();
  }, [action.reason]);

  const move = (columnId: string) => {
    if (!columnId || columnId === card.columnId) return;
    const position = cardsOf(board, columnId).length;
    const target = board.columns.find((column) => column.id === columnId)?.name ?? '';
    void handle(
      () => api.moveCard(board.id, card.id, { columnId, position, version: card.version }),
      t('Moved to {column}.', { column: target }),
    );
  };

  if (editing) {
    return (
      <li class="kb-card">
        <form
          class="ap-form single"
          onSubmit={(event) => {
            event.preventDefault();
            const values = new FormData(event.currentTarget as HTMLFormElement);
            const description = String(values.get('description') ?? '').trim();
            void handle(
              () =>
                api.updateCard(board.id, card.id, card.version, {
                  title: String(values.get('title') ?? '').trim(),
                  description: description || null,
                  priority: String(values.get('priority')) as CardPriority,
                }),
              t('Card saved.'),
            ).then((ok) => ok && setEditing(false));
          }}
        >
          <Field t={t} id={`title-${card.id}`} label={t('Title')}>
            <input id={`title-${card.id}`} name="title" class="input" required maxLength={200} defaultValue={card.title} disabled={action.busy} />
          </Field>
          <Field t={t} id={`desc-${card.id}`} label={t('Description (optional)')}>
            <textarea id={`desc-${card.id}`} name="description" class="textarea" rows={3} maxLength={20_000} defaultValue={card.description ?? ''} disabled={action.busy} />
          </Field>
          <Field t={t} id={`prio-${card.id}`} label={t('Priority')}>
            <select id={`prio-${card.id}`} name="priority" class="select" disabled={action.busy}>
              {PRIORITIES.map((item) => (
                <option key={item.value} value={item.value} selected={item.value === card.priority}>
                  {t(item.label)}
                </option>
              ))}
            </select>
          </Field>
          {action.error && !conflict && <ErrorNote i18n={i18n} error={action.error} />}
          <div class="ap-actions">
            <button class="btn btn-accent btn-sm" disabled={action.busy}>
              {t('Save card')}
            </button>
            <button type="button" class="btn btn-quiet btn-sm" disabled={action.busy} onClick={() => setEditing(false)}>
              {t('Cancel')}
            </button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li class="kb-card">
      <div class="kb-card-head">
        <h3>{card.title}</h3>
        {canEdit && (
          <button type="button" class="ap-icon-btn" aria-label={t('Edit {name}', { name: card.title })} onClick={() => setEditing(true)}>
            <Pencil size={15} />
          </button>
        )}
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
      {canEdit && (
        <label class="kb-move">
          <span class="sr-only">{t('Move {name} to…', { name: card.title })}</span>
          <select class="select" value="" disabled={action.busy} onChange={(event) => move(event.currentTarget.value)}>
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
      {action.error && !conflict && <ErrorNote i18n={i18n} error={action.error} />}
    </li>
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

function BoardView({ i18n, workspace, id }: Ready & { id: string }) {
  const { t, l } = i18n;
  const canEdit = workspace.role !== 'VIEWER';
  const state = useLoad(() => api.board(id), [id], 20_000);
  const [shown, setShown] = useState('');
  const [notice, setNotice] = useState<Notice>();

  return (
    <>
      <BackLink href={l('/dashboard/kanban')}>{t('All boards')}</BackLink>
      <LoadState i18n={i18n} state={state}>
        {(board) => {
          const current = board.columns.find((column) => column.id === shown) ?? board.columns[0];
          return (
            <>
              <PageHead title={board.name} {...(board.description ? { sub: board.description } : {})} />
              {canEdit && <AddCard i18n={i18n} board={board} onAdded={state.reload} />}
              <p class={notice?.tone === 'error' ? 'ap-field-error' : 'ap-hint'} role="status">
                {notice?.text}
              </p>
              {/* On narrow screens one column shows at a time; no dragging needed anywhere. */}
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
                      class={`kb-column${column.id === current?.id ? ' shown' : ''}`}
                      aria-labelledby={`col-${column.id}`}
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
                              canEdit={canEdit}
                              onChange={state.reload}
                              notify={setNotice}
                            />
                          ))}
                        </ul>
                      )}
                    </section>
                  );
                })}
              </div>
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
