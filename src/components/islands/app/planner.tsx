import { useEffect, useState } from 'preact/hooks';
import type { LangProps } from '../../../i18n/app';
import { api, type BoardSummary, type Issue, type Plan, type PlanStatus, type Project, type Repository } from '../../../lib/api';
import { PRIORITIES } from './kanban';
import { BackLink, Empty, ErrorNote, Field, LoadState, PageHead, WithWorkspace, formatCost, formatDate, useAction, useLoad, type Ready } from './ui';

/**
 * Planner (C40, backend/src/routes/plans.ts). The worker writes the plan in
 * the background and may stop to ask questions; approving it creates one card
 * per task in a board column, all at once. Nothing here writes code.
 */

export const PLAN_STATUS: Record<PlanStatus, string> = {
  DRAFT: 'Queued',
  PLANNING: 'Planning',
  NEEDS_INPUT: 'Needs your answers',
  READY: 'Ready to approve',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  FAILED: 'Failed',
};

/** The worker is still on it: keep asking. */
export const isPlanning = (status: PlanStatus) => status === 'DRAFT' || status === 'PLANNING';

type Source = 'objective' | 'issue' | 'repository';

function PlanStatusPill({ t, status }: { t: Ready['i18n']['t']; status: PlanStatus }) {
  return <span class={`ap-status ${status === 'APPROVED' ? 'done' : status === 'FAILED' || status === 'REJECTED' ? 'fail' : isPlanning(status) ? 'live' : 'wait'}`}>{t(PLAN_STATUS[status])}</span>;
}

function NewPlan({ i18n, workspace }: Ready) {
  const { t, l } = i18n;
  const [source, setSource] = useState<Source>('objective');
  const options = useLoad(async () => {
    const [issues, repositories, projects] = await Promise.all([
      api.issues(workspace.id, { type: 'issue', state: 'open' }).then(({ data }) => data, () => [] as Issue[]),
      api.repositories(workspace.id).then(({ data }) => data, () => [] as Repository[]),
      api.projects(workspace.id).then(({ data }) => data, () => [] as Project[]),
    ]);
    return { issues, repositories, projects };
  }, [workspace.id]);
  const save = useAction(i18n);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget as HTMLFormElement);
    const text = (key: string) => String(values.get(key) ?? '').trim();
    void save.run(async () => {
      const plan = await api.createPlan(workspace.id, {
        title: text('title'),
        model: text('model'),
        ...(source === 'objective' ? { objective: text('objective') } : {}),
        ...(source === 'issue' ? { issueId: text('issue') } : {}),
        ...(source === 'repository' ? { repositoryId: text('repository'), ...(text('objective') ? { objective: text('objective') } : {}) } : {}),
        ...(text('project') ? { projectId: text('project') } : {}),
      });
      window.location.assign(l(`/dashboard/planner?id=${plan.id}`));
    });
  };
  const data = options.data;
  return (
    <form class="ap-form" onSubmit={submit}>
      <Field t={t} id="pl-title" label={t('Title')}>
        <input id="pl-title" name="title" class="input" required maxLength={200} disabled={save.busy} />
      </Field>
      <Field t={t} id="pl-model" label={t('Model')} hint={t('The model id your provider uses, for example anthropic/claude-sonnet-4-5.')}>
        <input id="pl-model" name="model" class="input" required maxLength={100} placeholder="openai/gpt-4o-mini" disabled={save.busy} aria-describedby="pl-model-hint" />
      </Field>
      <fieldset class="ap-choices ap-wide" disabled={save.busy}>
        <legend class="label">{t('Plan from')}</legend>
        {(
          [
            ['objective', t('An objective')],
            ['issue', t('A GitHub issue')],
            ['repository', t('A repository')],
          ] as [Source, string][]
        ).map(([value, label]) => (
          <label key={value} class="ap-check">
            <input type="radio" name="source" value={value} checked={source === value} onChange={() => setSource(value)} />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      {source === 'issue' && (
        <Field t={t} id="pl-issue" label={t('Issue')}>
          <select id="pl-issue" name="issue" class="select" required disabled={save.busy}>
            {data?.issues.length ? (
              data.issues.map((issue) => (
                <option key={issue.id} value={issue.id}>
                  {issue.repository ? `${issue.repository}#${issue.number}` : `#${issue.number}`} {issue.title}
                </option>
              ))
            ) : (
              <option value="">{options.data ? t('No open issues. Sync GitHub first.') : t('Loading…')}</option>
            )}
          </select>
        </Field>
      )}
      {source === 'repository' && (
        <Field t={t} id="pl-repo" label={t('Repository')}>
          <select id="pl-repo" name="repository" class="select" required disabled={save.busy}>
            {data?.repositories.length ? (
              data.repositories.map((repository) => (
                <option key={repository.id} value={repository.id}>
                  {repository.fullName}
                </option>
              ))
            ) : (
              <option value="">{options.data ? t('No repositories. Connect GitHub first.') : t('Loading…')}</option>
            )}
          </select>
        </Field>
      )}
      {source !== 'issue' && (
        <div class="ap-wide">
          <Field t={t} id="pl-objective" label={source === 'objective' ? t('Objective') : t('Objective (optional)')}>
            <textarea id="pl-objective" name="objective" class="textarea" rows={4} maxLength={20000} required={source === 'objective'} disabled={save.busy} />
          </Field>
        </div>
      )}
      {(data?.projects.length ?? 0) > 0 && (
        <Field t={t} id="pl-project" label={t('Project (optional)')}>
          <select id="pl-project" name="project" class="select" disabled={save.busy}>
            <option value="">{t('No project')}</option>
            {data!.projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      {save.error && <ErrorNote i18n={i18n} error={save.error} />}
      <div class="ap-save ap-wide">
        <button class="btn btn-accent" disabled={save.busy}>
          {save.busy ? t('Starting…') : t('Create plan')}
        </button>
        <span class="ap-hint">{t('The Planner reads the repository only. It uses the workspace model keys and counts toward the budget.')}</span>
      </div>
    </form>
  );
}

function PlanList(ready: Ready) {
  const { i18n, workspace } = ready;
  const { t, l, lang } = i18n;
  const canEdit = workspace.role !== 'VIEWER';
  const state = useLoad(() => api.plans(workspace.id).then(({ data }) => data), [workspace.id], 15_000);
  return (
    <>
      <PageHead title={t('Planner')} sub={t('Turn an objective, an issue or a repository into a plan, answer its questions and approve it into cards.')} />
      <LoadState i18n={i18n} state={state}>
        {(plans) =>
          plans.length === 0 ? (
            <Empty title={t('No plans yet')}>
              <p>{canEdit ? t('Describe what you want to build. The Planner splits it into tasks with acceptance criteria.') : t('Editors create plans. Nothing to show yet.')}</p>
            </Empty>
          ) : (
            <ul class="erd-list">
              {plans.map((plan) => (
                <li key={plan.id}>
                  <a class="ap-link" href={l(`/dashboard/planner?id=${plan.id}`)}>
                    {plan.title}
                  </a>
                  <span class="ap-hint">
                    <PlanStatusPill t={t} status={plan.status} /> {formatDate(plan.createdAt, lang)}
                  </span>
                </li>
              ))}
            </ul>
          )
        }
      </LoadState>
      {canEdit && (
        <section class="ap-section" aria-labelledby="pl-new">
          <h2 id="pl-new">{t('New plan')}</h2>
          <NewPlan {...ready} />
        </section>
      )}
    </>
  );
}

function Questions({ i18n, plan, onSaved }: { i18n: Ready['i18n']; plan: Plan; onSaved: (plan: Plan) => void }) {
  const { t } = i18n;
  const open = plan.questions.filter((item) => item.answer === null);
  const save = useAction(i18n);
  return (
    <section class="ap-section" aria-labelledby="pl-questions">
      <h2 id="pl-questions">{t('Questions')}</h2>
      <p class="ap-hint">{t('The Planner stopped because it was missing something. Answer and it plans again.')}</p>
      <form
        class="ap-form single"
        onSubmit={(event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget as HTMLFormElement);
          const answers = open.map((item) => ({ questionId: item.id, answer: String(values.get(item.id) ?? '').trim() })).filter((item) => item.answer);
          if (answers.length === 0) return;
          void save.run(async () => onSaved(await api.answerPlan(plan.id, answers)));
        }}
      >
        {open.map((item) => (
          <Field key={item.id} t={t} id={`pl-q-${item.id}`} label={item.question}>
            <textarea id={`pl-q-${item.id}`} name={item.id} class="textarea" rows={2} maxLength={5000} required disabled={save.busy} />
          </Field>
        ))}
        {save.error && <ErrorNote i18n={i18n} error={save.error} />}
        <div class="ap-save">
          <button class="btn btn-accent" disabled={save.busy}>
            {t('Send answers')}
          </button>
        </div>
      </form>
    </section>
  );
}

function Approve({ i18n, workspaceId, plan, onSaved }: { i18n: Ready['i18n']; workspaceId: string; plan: Plan; onSaved: (plan: Plan) => void }) {
  const { t } = i18n;
  const boards = useLoad(() => api.boards(workspaceId).then(({ data }) => data), [workspaceId]);
  const [boardId, setBoardId] = useState('');
  const columns = useLoad(() => (boardId ? api.board(boardId).then((board) => board.columns) : Promise.resolve([])), [boardId]);
  const [columnId, setColumnId] = useState('');
  const act = useAction(i18n);
  const [rejecting, setRejecting] = useState(false);
  useEffect(() => setColumnId(columns.data?.[0]?.id ?? ''), [columns.data]);
  const count = plan.document?.tasks.length ?? 0;
  return (
    <section class="ap-section" aria-labelledby="pl-approve">
      <h2 id="pl-approve">{t('Approve')}</h2>
      <LoadState i18n={i18n} state={boards}>
        {(list: BoardSummary[]) =>
          list.length === 0 ? (
            <p class="ap-none">{t('Create a Kanban board first; the tasks become its cards.')}</p>
          ) : (
            <form
              class="ap-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (!boardId || !columnId) return;
                void act.run(async () => onSaved(await api.approvePlan(plan.id, { boardId, columnId })));
              }}
            >
              <Field t={t} id="pl-board" label={t('Board')}>
                <select id="pl-board" class="select" required value={boardId} onChange={(event) => setBoardId(event.currentTarget.value)}>
                  <option value="">{t('Choose a board')}</option>
                  {list.map((board) => (
                    <option key={board.id} value={board.id}>
                      {board.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field t={t} id="pl-column" label={t('Column')}>
                <select id="pl-column" class="select" required value={columnId} disabled={!boardId || !columns.data} onChange={(event) => setColumnId(event.currentTarget.value)}>
                  {(columns.data ?? []).map((column) => (
                    <option key={column.id} value={column.id}>
                      {column.name}
                    </option>
                  ))}
                </select>
              </Field>
              {act.error && <ErrorNote i18n={i18n} error={act.error} />}
              <div class="ap-save ap-wide">
                <button class="btn btn-accent" disabled={act.busy || !boardId || !columnId}>
                  {t('Approve and create {count} cards', { count })}
                </button>
                {rejecting ? (
                  <>
                    <span>{t('Reject this plan? It can’t be approved later.')}</span>
                    <button
                      type="button"
                      class="btn btn-ghost btn-sm"
                      disabled={act.busy}
                      onClick={() => void act.run(async () => onSaved(await api.rejectPlan(plan.id)))}
                    >
                      {t('Reject')}
                    </button>
                    <button type="button" class="btn btn-quiet btn-sm" onClick={() => setRejecting(false)}>
                      {t('Cancel')}
                    </button>
                  </>
                ) : (
                  <button type="button" class="btn btn-quiet" onClick={() => setRejecting(true)}>
                    {t('Reject plan')}
                  </button>
                )}
              </div>
            </form>
          )
        }
      </LoadState>
    </section>
  );
}

function PlanDocumentView({ i18n, plan }: { i18n: Ready['i18n']; plan: Plan }) {
  const { t } = i18n;
  const document = plan.document;
  if (!document) return null;
  const priority = (value: string) => t(PRIORITIES.find((item) => item.value === value)?.label ?? value);
  return (
    <>
      <section class="ap-section" aria-labelledby="pl-summary">
        <h2 id="pl-summary">{t('Summary')}</h2>
        <p class="ap-approval-message">{document.summary}</p>
      </section>
      <section class="ap-section" aria-labelledby="pl-tasks">
        <h2 id="pl-tasks">{t('Tasks')}</h2>
        {document.tasks.length === 0 ? (
          <p class="ap-none">{t('No tasks.')}</p>
        ) : (
          document.tasks.map((task) => (
            <details key={task.key} class="erd-table pl-task" open>
              <summary>
                <code>{task.key}</code>
                <strong>{task.title}</strong>
                <span class="ap-pill">{priority(task.priority)}</span>
                {task.dependsOn.length > 0 && <span class="ap-hint">{t('After {keys}', { keys: task.dependsOn.join(', ') })}</span>}
              </summary>
              {task.description && <p class="ap-approval-message">{task.description}</p>}
              <h4 class="ap-kicker">{t('Acceptance criteria')}</h4>
              <ul class="erd-issues">
                {task.acceptanceCriteria.map((criterion) => (
                  <li key={criterion}>{criterion}</li>
                ))}
              </ul>
            </details>
          ))
        )}
      </section>
      {document.risks.length > 0 && (
        <section class="ap-section" aria-labelledby="pl-risks">
          <h2 id="pl-risks">{t('Risks')}</h2>
          <ul class="ap-events">
            {document.risks.map((risk) => (
              <li key={risk.description}>
                {risk.description}
                {risk.mitigation && <span class="ap-hint"> {t('Mitigation: {text}', { text: risk.mitigation })}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function PlanDetail({ i18n, workspace, id }: Ready & { id: string }) {
  const { t, l, lang } = i18n;
  const canEdit = workspace.role !== 'VIEWER';
  const [live, setLive] = useState(true);
  const state = useLoad(() => api.plan(id), [id], live ? 4_000 : 0);
  const [override, setOverride] = useState<Plan | null>(null);
  const plan = override && state.data && override.updatedAt >= state.data.updatedAt ? override : state.data;
  useEffect(() => setLive(plan ? isPlanning(plan.status) : true), [plan?.status]);
  const saved = (next: Plan) => {
    setOverride(next);
    void state.reload();
  };
  return (
    <>
      <BackLink href={l('/dashboard/planner')}>{t('All plans')}</BackLink>
      <LoadState i18n={i18n} state={state}>
        {() =>
          plan && (
            <>
              <PageHead title={plan.title} sub={t('Created {date} · {model} · {cost}', { date: formatDate(plan.createdAt, lang), model: plan.model, cost: formatCost(plan.cost) })}>
                <PlanStatusPill t={t} status={plan.status} />
              </PageHead>
              {isPlanning(plan.status) && (
                <p class="ap-note" role="status">
                  {t('The Planner is working. This page refreshes on its own.')}
                </p>
              )}
              {plan.status === 'FAILED' && <ErrorNote i18n={i18n} error={t('The Planner couldn’t finish this plan.')} />}
              {plan.error && plan.status === 'FAILED' && <p class="ap-hint">{plan.error}</p>}
              {plan.objective && (
                <section class="ap-section" aria-labelledby="pl-objective-title">
                  <h2 id="pl-objective-title">{t('Objective')}</h2>
                  <p class="ap-approval-message">{plan.objective}</p>
                </section>
              )}
              {plan.questions.some((item) => item.answer !== null) && (
                <section class="ap-section" aria-labelledby="pl-answered">
                  <h2 id="pl-answered">{t('Answered')}</h2>
                  <dl class="pl-answers">
                    {plan.questions
                      .filter((item) => item.answer !== null)
                      .map((item) => (
                        <div key={item.id}>
                          <dt>{item.question}</dt>
                          <dd>{item.answer}</dd>
                        </div>
                      ))}
                  </dl>
                </section>
              )}
              {plan.status === 'NEEDS_INPUT' && canEdit && <Questions i18n={i18n} plan={plan} onSaved={saved} />}
              <PlanDocumentView i18n={i18n} plan={plan} />
              {plan.status === 'READY' && canEdit && <Approve i18n={i18n} workspaceId={workspace.id} plan={plan} onSaved={saved} />}
              {plan.status === 'APPROVED' && plan.boardId && (
                <p class="ap-note">
                  {t('{count} cards created.', { count: plan.cardIds.length })}{' '}
                  <a class="ap-link" href={l(`/dashboard/kanban?id=${plan.boardId}`)}>
                    {t('Open the board')}
                  </a>
                </p>
              )}
            </>
          )
        }
      </LoadState>
    </>
  );
}

export default function PlannerView({ lang }: LangProps) {
  return (
    <WithWorkspace lang={lang}>
      {(ready) => {
        const id = new URLSearchParams(window.location.search).get('id');
        return id ? <PlanDetail {...ready} id={id} /> : <PlanList {...ready} />;
      }}
    </WithWorkspace>
  );
}
