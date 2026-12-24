import { useState } from 'preact/hooks';
import { KeyRound, Plus } from 'lucide-preact';
import type { AppI18n, LangProps } from '../../../i18n/app';
import {
  api,
  invalidFields,
  mcpToolOptions,
  type Agent,
  type AgentConfig,
  type AgentMcpTools,
  type AgentTestResponse,
  type AgentTool,
  type AgentVersion,
  type ApiError,
  type McpToolOption,
  type Project,
} from '../../../lib/api';
import {
  BackLink,
  Empty,
  ErrorNote,
  Field,
  LoadState,
  LoadStatus,
  PageHead,
  WithWorkspace,
  formatCost,
  formatDate,
  useAction,
  useLoad,
  type Ready,
} from './ui';
import { AgentsMdPanel, CompareVersions, RepositoryAgentsMdPanel, TestCases, TestHistory, VersionList } from './agent-lab';

/** Tool names come from the API in English; these are the ones the app translates. */
export const TOOL_TEXT: Record<string, { label: string; description: string }> = {
  http_request: { label: 'HTTP request', description: 'Call an external HTTP API.' },
  github_read: { label: 'GitHub (read)', description: 'Read code, issues and pull requests of the connected repositories.' },
  github_write: { label: 'GitHub (write)', description: 'Create branches, commits and pull requests. Never pushes to the default branch.' },
  kanban: { label: 'Kanban', description: 'Create, move and comment cards on the project boards.' },
  code_exec: { label: 'Code execution', description: 'Run commands inside an isolated sandbox.' },
  mcp: { label: 'MCP servers', description: 'Call tools of the MCP servers an admin allowed in this workspace.' },
};

/** Choosable MCP tools and the chosen ones that are no longer allowed. */
type McpChoice = { options: McpToolOption[]; stale?: string[] };

/** Which MCP tools a version may call; none checked means no MCP tool at all. */
function McpToolFields({ i18n: { t }, mcp, initial, disabled }: { i18n: AppI18n; mcp: McpChoice | null; initial?: AgentVersion | null; disabled: boolean }) {
  const chosen = initial?.mcpTools ?? [];
  // Without the list the choice can't be shown; keep it as it is instead of widening it.
  if (!mcp) return <>{chosen.map((ref) => <input key={ref} type="hidden" name="mcpTools" value={ref} />)}</>;
  const stale = mcp.stale ?? [];
  if (mcp.options.length === 0 && stale.length === 0) return null;
  return (
    <fieldset class="ap-tools-list ap-wide" disabled={disabled} aria-describedby="mcp-tools-hint">
      <legend class="label">{t('MCP tools this agent can call')}</legend>
      <p class="ap-hint" id="mcp-tools-hint">
        {t('Needs the MCP servers tool. The agent can call only the tools you check; with none checked it can’t call any.')}
      </p>
      {mcp.options.map((option) => (
        <label key={option.ref} class="checkbox">
          <input type="checkbox" name="mcpTools" value={option.ref} defaultChecked={chosen.includes(option.ref)} />
          <span>
            {option.tool}
            <small class="ap-hint">
              {option.serverEnabled ? option.serverName : t('{server} (turned off)', { server: option.serverName })}
            </small>
          </span>
        </label>
      ))}
      {stale.length > 0 && (
        <p class="ap-hint">
          {t('{count} chosen tools are no longer allowed in this workspace; saving drops them. With nothing checked the agent can’t call any MCP tool.', { count: stale.length })}
        </p>
      )}
    </fieldset>
  );
}

const toolLabel = (t: AppI18n['t'], tool: Pick<AgentTool, 'id' | 'label'>) =>
  TOOL_TEXT[tool.id] ? t(TOOL_TEXT[tool.id].label) : tool.label;

const DEFAULTS = { maxSteps: 10, timeoutMs: 120_000 };

/** Reads the configuration fields of a form; numbers left empty stay unset. */
function readConfig(form: HTMLFormElement): AgentConfig {
  const values = new FormData(form);
  const text = (name: string) => String(values.get(name) ?? '').trim();
  const number = (name: string) => (text(name) === '' ? null : Number(text(name)));
  return {
    instructions: text('instructions'),
    model: text('model'),
    fallbackModel: text('fallbackModel') || null,
    tools: values.getAll('tools').map(String),
    mcpTools: values.getAll('mcpTools').map(String),
    maxSteps: number('maxSteps') ?? DEFAULTS.maxSteps,
    timeoutMs: Math.round((number('timeout') ?? DEFAULTS.timeoutMs / 1000) * 1000),
    maxCost: number('maxCost'),
    temperature: number('temperature'),
    ...(text('note') ? { note: text('note') } : {}),
  };
}

/** Instructions, model, tools and limits; shared by "create" and "save new version". */
function ConfigFields({
  i18n,
  prefix,
  tools,
  mcp = null,
  initial,
  invalid,
  disabled,
  withNote,
}: {
  i18n: AppI18n;
  prefix: string;
  tools: AgentTool[];
  mcp?: McpChoice | null;
  initial?: AgentVersion | null;
  invalid: string[];
  disabled: boolean;
  withNote?: boolean;
}) {
  const { t } = i18n;
  const id = (name: string) => `${prefix}-${name}`;
  const bad = (name: string) => invalid.includes(name);
  const aria = (name: string, hint = false) => ({
    'aria-invalid': bad(name) ? ('true' as const) : undefined,
    'aria-describedby': bad(name) ? `${id(name)}-error` : hint ? `${id(name)}-hint` : undefined,
  });
  return (
    <>
      <div class="ap-wide">
        <Field t={t} id={id('instructions')} label={t('Instructions')} invalid={bad('instructions')}>
          <textarea
            id={id('instructions')}
            name="instructions"
            class="textarea"
            rows={6}
            required
            maxLength={20_000}
            disabled={disabled}
            defaultValue={initial?.instructions ?? ''}
            {...aria('instructions')}
          />
        </Field>
      </div>
      <Field t={t} id={id('model')} label={t('Model')} hint={t('The model id your provider uses, for example anthropic/claude-sonnet-4-5.')} invalid={bad('model')}>
        <input id={id('model')} name="model" class="input" required maxLength={120} disabled={disabled} defaultValue={initial?.model ?? ''} {...aria('model', true)} />
      </Field>
      <Field t={t} id={id('fallbackModel')} label={t('Fallback model (optional)')} invalid={bad('fallbackModel')}>
        <input id={id('fallbackModel')} name="fallbackModel" class="input" maxLength={120} disabled={disabled} defaultValue={initial?.fallbackModel ?? ''} {...aria('fallbackModel')} />
      </Field>
      <fieldset class="ap-tools-list ap-wide" disabled={disabled}>
        <legend class="label">{t('Allowed tools')}</legend>
        {tools.length === 0 && <p class="ap-hint">{t('No tools available.')}</p>}
        {tools.map((tool) => (
          <label key={tool.id} class="checkbox">
            <input type="checkbox" name="tools" value={tool.id} defaultChecked={initial?.tools.includes(tool.id) ?? false} />
            <span>
              {toolLabel(t, tool)}
              {tool.writes && <small class="ap-pill">{t('Writes')}</small>}
              <small class="ap-hint">{TOOL_TEXT[tool.id] ? t(TOOL_TEXT[tool.id].description) : tool.description}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <McpToolFields i18n={i18n} mcp={mcp} initial={initial} disabled={disabled} />
      <Field t={t} id={id('maxSteps')} label={t('Max steps')} invalid={bad('maxSteps')}>
        <input id={id('maxSteps')} name="maxSteps" class="input" type="number" min={1} max={100} required disabled={disabled} defaultValue={String(initial?.maxSteps ?? DEFAULTS.maxSteps)} {...aria('maxSteps')} />
      </Field>
      <Field t={t} id={id('timeout')} label={t('Timeout (seconds)')} invalid={bad('timeoutMs')}>
        <input id={id('timeout')} name="timeout" class="input" type="number" min={1} max={900} required disabled={disabled} defaultValue={String((initial?.timeoutMs ?? DEFAULTS.timeoutMs) / 1000)} {...aria('timeoutMs')} />
      </Field>
      <Field t={t} id={id('maxCost')} label={t('Cost limit per run, USD (optional)')} invalid={bad('maxCost')}>
        <input id={id('maxCost')} name="maxCost" class="input" type="number" min={0.0001} max={1000} step="any" disabled={disabled} defaultValue={initial?.maxCost == null ? '' : String(initial.maxCost)} {...aria('maxCost')} />
      </Field>
      <Field t={t} id={id('temperature')} label={t('Temperature (optional)')} invalid={bad('temperature')}>
        <input id={id('temperature')} name="temperature" class="input" type="number" min={0} max={2} step="0.1" disabled={disabled} defaultValue={initial?.temperature == null ? '' : String(initial.temperature)} {...aria('temperature')} />
      </Field>
      {withNote && (
        <div class="ap-wide">
          <Field t={t} id={id('note')} label={t('What changed (optional)')} invalid={bad('note')}>
            <input id={id('note')} name="note" class="input" maxLength={500} disabled={disabled} {...aria('note')} />
          </Field>
        </div>
      )}
    </>
  );
}

function CreateAgent({ i18n, workspace, projects, tools, mcpOptions }: Ready & { projects: Project[]; tools: AgentTool[]; mcpOptions: McpToolOption[] | null }) {
  const { t, l } = i18n;
  const create = useAction(i18n);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (create.busy) return;
    const form = event.currentTarget as HTMLFormElement;
    const values = new FormData(form);
    const name = String(values.get('name') ?? '').trim();
    const description = String(values.get('description') ?? '').trim();
    const projectId = String(values.get('projectId') ?? '');
    void create.run(async () => {
      const agent = await api.createAgent(workspace.id, {
        name,
        ...(description ? { description } : {}),
        ...(projectId ? { projectId } : {}),
        config: readConfig(form),
      });
      window.location.assign(l(`/dashboard/agents?id=${agent.id}`));
    });
  };
  const invalid = invalidFields(create.reason);
  return (
    <form class="ap-form ap-panel" onSubmit={submit} aria-labelledby="new-agent">
      <h2 id="new-agent" class="ap-wide">{t('New agent')}</h2>
      <Field t={t} id="ag-name" label={t('Name')} invalid={invalid.includes('name')}>
        <input id="ag-name" name="name" class="input" required maxLength={100} disabled={create.busy} aria-invalid={invalid.includes('name') ? 'true' : undefined} />
      </Field>
      {projects.length > 0 ? (
        <Field t={t} id="ag-project" label={t('Project (optional)')}>
          <select id="ag-project" name="projectId" class="select" disabled={create.busy}>
            <option value="">{t('No project')}</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </Field>
      ) : (
        <span />
      )}
      <div class="ap-wide">
        <Field t={t} id="ag-description" label={t('Description (optional)')}>
          <input id="ag-description" name="description" class="input" maxLength={500} disabled={create.busy} />
        </Field>
      </div>
      <ConfigFields i18n={i18n} prefix="ag" tools={tools} mcp={mcpOptions && { options: mcpOptions }} invalid={invalid} disabled={create.busy} />
      {create.error && <ErrorNote i18n={i18n} error={create.error} />}
      <button class="btn btn-accent" disabled={create.busy}>
        {create.busy ? t('Creating…') : t('Create agent')}
      </button>
    </form>
  );
}

function AgentList(ready: Ready) {
  const { i18n, workspace } = ready;
  const { t, l, lang } = i18n;
  const canEdit = workspace.role !== 'VIEWER';
  const [creating, setCreating] = useState(false);
  const state = useLoad(async () => {
    const [agents, projects, tools, mcpOptions] = await Promise.all([
      api.agents(workspace.id),
      api.projects(workspace.id),
      api.agentTools(),
      // Optional: without it the MCP tool choice is just not offered.
      api.mcpServers(workspace.id).then(({ data }) => mcpToolOptions(data), () => null),
    ]);
    return { agents: agents.data, projects: projects.data, tools: tools.data, mcpOptions };
  }, [workspace.id]);
  const { data } = state;
  const projectName = (agent: Agent) => data?.projects.find((item) => item.id === agent.projectId)?.name;
  const openForm = () => {
    setCreating(true);
    requestAnimationFrame(() => document.getElementById('ag-name')?.focus());
  };

  return (
    <>
      <PageHead title={t('Agents')} sub={t('Saved agents with versions, tool permissions and test cases.')}>
        {canEdit && data && !creating && (
          <button type="button" class="btn btn-accent" onClick={openForm}>
            <Plus size={15} /> {t('Create agent')}
          </button>
        )}
      </PageHead>
      <LoadStatus i18n={i18n} state={state} />
      {data && creating && <CreateAgent {...ready} projects={data.projects} tools={data.tools} mcpOptions={data.mcpOptions} />}
      {data?.agents.length === 0 && !creating && (
        <Empty title={t('No agents yet')}>
          <p>{t('An agent is a model with instructions, allowed tools and limits. Every change is saved as a new version.')}</p>
          {canEdit && (
            <button type="button" class="btn btn-ghost" onClick={openForm}>
              {t('Create agent')}
            </button>
          )}
        </Empty>
      )}
      {data && data.agents.length > 0 && (
        <ul class="ap-cards">
          {data.agents.map((agent) => (
            <li key={agent.id} class="ap-card-link">
              <h3>
                <a href={l(`/dashboard/agents?id=${agent.id}`)}>{agent.name}</a>
              </h3>
              {agent.description && <p>{agent.description}</p>}
              <div class="ap-pills">
                {agent.latestVersion && (
                  <span class="ap-pill accent">{t('Version {version}', { version: agent.latestVersion.version })}</span>
                )}
                {agent.latestVersion && <span class="ap-pill">{agent.latestVersion.model}</span>}
                {projectName(agent) && <span class="ap-pill">{projectName(agent)}</span>}
                <span class="ap-hint">{t('Updated {date}', { date: formatDate(agent.updatedAt, lang) })}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function TestAgent({ i18n, agentId, versions, onRan }: { i18n: AppI18n; agentId: string; versions: AgentVersion[]; onRan?: () => void }) {
  const { t, l } = i18n;
  const [version, setVersion] = useState(versions[0]?.version ?? 1);
  const [input, setInput] = useState('');
  const [result, setResult] = useState<AgentTestResponse>();
  const test = useAction(i18n);
  const reasonCode = (test.reason as ApiError | undefined)?.code;
  const missingProvider = reasonCode === 'LLM_NOT_CONFIGURED' || reasonCode === 'LLM_KEY_REQUIRED';
  const outcome = result?.data[0];
  return (
    <form
      class="ap-form single"
      onSubmit={(event) => {
        event.preventDefault();
        if (test.busy || !input.trim()) return;
        setResult(undefined);
        // The input stays in the box whatever happens.
        void test.run(async () => {
          setResult(await api.testAgent(agentId, version, input));
          onRan?.();
        });
      }}
    >
      <Field t={t} id="test-version" label={t('Version to test')}>
        <select id="test-version" class="select" value={version} disabled={test.busy} onChange={(event) => setVersion(Number(event.currentTarget.value))}>
          {versions.map((item) => (
            <option key={item.id} value={item.version}>
              {t('Version {version}', { version: item.version })}
            </option>
          ))}
        </select>
      </Field>
      <Field t={t} id="test-input" label={t('Input')}>
        <textarea id="test-input" class="textarea" rows={4} required maxLength={20_000} value={input} disabled={test.busy} onInput={(event) => setInput(event.currentTarget.value)} />
      </Field>
      <button class="btn btn-accent" disabled={test.busy}>
        {test.busy ? t('Running test…') : t('Run test')}
      </button>
      <div aria-live="polite">
        {test.error && <ErrorNote i18n={i18n} error={test.error} />}
        {missingProvider && (
          <a class="btn btn-ghost" href={l('/user/settings#providers')}>
            <KeyRound size={15} /> {t('Add a model provider')}
          </a>
        )}
        {outcome && (
          <div class="ap-test-result">
            <dl class="ap-facts">
              <div>
                <dt>{t('Status')}</dt>
                <dd>{outcome.status === 'SUCCEEDED' ? t('Succeeded') : t('Failed')}</dd>
              </div>
              <div>
                <dt>{t('Duration')}</dt>
                <dd>{(outcome.durationMs / 1000).toFixed(1)} s</dd>
              </div>
              <div>
                <dt>{t('Cost')}</dt>
                <dd>{formatCost(outcome.cost)}</dd>
              </div>
              {outcome.model && (
                <div>
                  <dt>{t('Model')}</dt>
                  <dd>{outcome.model}</dd>
                </div>
              )}
            </dl>
            {outcome.error && <ErrorNote i18n={i18n} error={outcome.error} />}
            {outcome.output !== null && (
              <>
                <h3 class="ap-kicker">{t('Output')}</h3>
                <pre class="ap-output" tabIndex={0}>
                  {outcome.output}
                </pre>
              </>
            )}
          </div>
        )}
      </div>
    </form>
  );
}

function NewVersion({
  i18n,
  agentId,
  latest,
  tools,
  mcp,
  onSaved,
}: {
  i18n: AppI18n;
  agentId: string;
  latest: AgentVersion | null;
  tools: AgentTool[];
  mcp: AgentMcpTools | null;
  onSaved: (version: AgentVersion) => Promise<void>;
}) {
  const { t } = i18n;
  const save = useAction(i18n);
  const [saved, setSaved] = useState('');
  return (
    <form
      // A new key resets the fields to the version just saved.
      key={latest?.id}
      class="ap-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (save.busy) return;
        const config = readConfig(event.currentTarget as HTMLFormElement);
        setSaved('');
        void save.run(async () => {
          const version = await api.saveAgentVersion(agentId, config);
          await onSaved(version);
          setSaved(t('Version {version} saved.', { version: version.version }));
        });
      }}
    >
      <ConfigFields
        i18n={i18n}
        prefix="ver"
        tools={tools}
        mcp={mcp && { options: mcp.data, stale: mcp.stale }}
        initial={latest}
        invalid={invalidFields(save.reason)}
        disabled={save.busy}
        withNote
      />
      {save.error && <ErrorNote i18n={i18n} error={save.error} />}
      <div class="ap-save">
        <button class="btn btn-accent" disabled={save.busy}>
          {t('Save new version')}
        </button>
        <span role="status">{saved}</span>
      </div>
    </form>
  );
}

function AgentDetailView({ i18n, workspace, id }: Ready & { id: string }) {
  const { t, l } = i18n;
  const canEdit = workspace.role !== 'VIEWER';
  // Bumped after each test, so the history shows it without a page reload.
  const [runs, setRuns] = useState(0);
  const ran = () => setRuns((count) => count + 1);
  const state = useLoad(async () => {
    const [agent, versions, tools, mcp] = await Promise.all([
      api.agent(id),
      api.agentVersions(id),
      api.agentTools(),
      // Optional: without it the MCP choice keeps what the version has.
      api.agentMcpTools(id).catch(() => null),
    ]);
    return { agent, versions: versions.data, tools: tools.data, mcp };
  }, [id]);

  return (
    <>
      <BackLink href={l('/dashboard/agents')}>{t('All agents')}</BackLink>
      <LoadState i18n={i18n} state={state}>
        {({ agent, versions, tools, mcp }) => {
          const latest = agent.latestVersion;
          const enabled = tools.filter((tool) => latest?.tools.includes(tool.id));
          const chosenMcp = mcp?.data.filter((option) => option.selected) ?? [];
          return (
            <>
              <PageHead title={agent.name} {...(agent.description ? { sub: agent.description } : {})} />
              {latest && (
                <dl class="ap-facts">
                  <div>
                    <dt>{t('Version')}</dt>
                    <dd>{latest.version}</dd>
                  </div>
                  <div>
                    <dt>{t('Model')}</dt>
                    <dd>{latest.model}</dd>
                  </div>
                  <div>
                    <dt>{t('Max steps')}</dt>
                    <dd>{latest.maxSteps}</dd>
                  </div>
                  <div>
                    <dt>{t('Timeout')}</dt>
                    <dd>{latest.timeoutMs / 1000} s</dd>
                  </div>
                  <div>
                    <dt>{t('Cost limit')}</dt>
                    <dd>{latest.maxCost === null ? t('No limit') : formatCost(latest.maxCost)}</dd>
                  </div>
                </dl>
              )}
              <section class="ap-section" aria-labelledby="agent-tools">
                <h2 id="agent-tools">{t('Allowed tools')}</h2>
                {enabled.length === 0 ? (
                  <p class="ap-none">{t('This agent can’t use tools.')}</p>
                ) : (
                  <ul class="ap-pills">
                    {enabled.map((tool) => (
                      <li key={tool.id} class="ap-pill">
                        {toolLabel(t, tool)}
                      </li>
                    ))}
                  </ul>
                )}
                {latest?.tools.includes('mcp') && mcp && (
                  <p class="ap-hint">
                    {mcp.mode === 'none'
                      ? t('MCP: no tool chosen, so the agent can’t call any.')
                      : t('MCP: {tools}.', { tools: chosenMcp.map((option) => `${option.serverName} · ${option.tool}`).join(', ') || t('none still allowed') })}
                  </p>
                )}
              </section>
              {latest && (
                <section class="ap-section" aria-labelledby="agent-instructions">
                  <h2 id="agent-instructions">{t('Instructions')}</h2>
                  <pre class="ap-output" tabIndex={0}>
                    {latest.instructions}
                  </pre>
                </section>
              )}
              {canEdit && versions.length > 0 && (
                <section class="ap-section" aria-labelledby="agent-test">
                  <h2 id="agent-test">{t('Test')}</h2>
                  <p class="ap-hint">{t('Runs one input against the version you choose. It uses your model provider key.')}</p>
                  <TestAgent i18n={i18n} agentId={agent.id} versions={versions} onRan={ran} />
                </section>
              )}
              {canEdit && (
                <section class="ap-section" aria-labelledby="agent-edit">
                  <h2 id="agent-edit">{t('Edit configuration')}</h2>
                  <p class="ap-hint">{t('Saving creates a new version. Earlier versions never change.')}</p>
                  <NewVersion i18n={i18n} agentId={agent.id} latest={latest} tools={tools} mcp={mcp} onSaved={state.reload} />
                </section>
              )}
              <TestCases i18n={i18n} agentId={agent.id} versions={versions} canEdit={canEdit} onRan={ran} />
              <TestHistory i18n={i18n} agentId={agent.id} versions={versions} refresh={runs} />
              <section class="ap-section" aria-labelledby="agent-compare">
                <h2 id="agent-compare">{t('Compare versions')}</h2>
                <CompareVersions i18n={i18n} agentId={agent.id} versions={versions} canEdit={canEdit} onRan={ran} />
              </section>
              <section class="ap-section" aria-labelledby="agent-versions">
                <h2 id="agent-versions">{t('Versions')}</h2>
                <p class="ap-hint">{t('Restoring copies an earlier version as a new one. Nothing is deleted.')}</p>
                <VersionList i18n={i18n} agentId={agent.id} versions={versions} canEdit={canEdit} onRestored={state.reload} />
              </section>
              {versions.length > 0 && <AgentsMdPanel i18n={i18n} agentId={agent.id} versions={versions} />}
              {versions.length > 0 && (
                <section class="ap-section" aria-labelledby="agent-md-repo">
                  <h2 id="agent-md-repo">{t('AGENTS.md for a repository')}</h2>
                  <p class="ap-hint">{t('Reads the stack and commands of a connected repository and proposes the file as a pull request.')}</p>
                  <RepositoryAgentsMdPanel i18n={i18n} agentId={agent.id} versions={versions} workspaceId={workspace.id} canEdit={canEdit} />
                </section>
              )}
            </>
          );
        }}
      </LoadState>
    </>
  );
}

export default function AgentsView({ lang }: LangProps) {
  return (
    <WithWorkspace lang={lang}>
      {(ready) => {
        const id = new URLSearchParams(window.location.search).get('id');
        return id ? <AgentDetailView {...ready} id={id} /> : <AgentList {...ready} />;
      }}
    </WithWorkspace>
  );
}
