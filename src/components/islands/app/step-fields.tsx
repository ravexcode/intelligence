import type { AppI18n } from '../../../i18n/app';
import { api, type Agent, type WorkflowSummary } from '../../../lib/api';
import type { Connection, Step } from '../../../lib/scene';
import { NODE_LABELS } from './node-types';
import { useLoad } from './ui';

type Change = (patch: Partial<Step>) => void;
interface Props {
  i18n: AppI18n;
  step: Step;
  onChange: Change;
}

/**
 * Pins an agent step to one saved agent version (AG-2). A pinned step takes
 * instructions, model and limits from that version; a new version of the agent
 * changes nothing until someone pins it here and publishes again.
 */
function AgentPin({ i18n: { t }, step, agents, set }: { i18n: AppI18n; step: Step; agents: Agent[]; set: (config: Record<string, unknown>) => void }) {
  const agentId = typeof step.config.agentId === 'string' ? step.config.agentId : '';
  const pinned = typeof step.config.agentVersion === 'number' ? step.config.agentVersion : 0;
  const versions = useLoad(() => (agentId ? api.agentVersions(agentId).then(({ data }) => data) : Promise.resolve([])), [agentId]);
  const id = `${step.id}-agent`;
  const known = agents.some((agent) => agent.id === agentId);
  const choose = (next: string) => {
    const config = { ...step.config };
    delete config.agentId;
    delete config.agentVersion;
    if (next) {
      const agent = agents.find((item) => item.id === next);
      config.agentId = next;
      if (agent?.latestVersion) config.agentVersion = agent.latestVersion.version;
      delete config.model; // The pinned version brings its own model.
      if (config.prompt === '') delete config.prompt; // Optional when pinned; an empty one is invalid.
    }
    set(config);
  };
  return (
    <>
      <div class="field">
        <label class="label" for={id}>
          {t('Saved agent')}
        </label>
        <select id={id} class="select" value={agentId} onChange={(event) => choose(event.currentTarget.value)}>
          <option value="">{t('None: write the instructions here')}</option>
          {agentId && !known && <option value={agentId}>{t('Agent not found')}</option>}
          {agents.map((agent) => (
            <option key={agent.id} value={agent.id}>
              {agent.name}
            </option>
          ))}
        </select>
      </div>
      {agentId && (
        <div class="field">
          <label class="label" for={`${id}-version`}>
            {t('Pinned version')}
          </label>
          <select
            id={`${id}-version`}
            class="select"
            required
            value={pinned || ''}
            aria-describedby={`${id}-version-hint`}
            onChange={(event) => set({ ...step.config, agentVersion: Number(event.currentTarget.value) })}
          >
            {!pinned && <option value="">{t('Choose a version')}</option>}
            {versions.data?.map((item) => (
              <option key={item.id} value={item.version}>
                {t('Version {version}', { version: item.version })} · {item.model}
              </option>
            ))}
            {pinned > 0 && versions.data && !versions.data.some((item) => item.version === pinned) && (
              <option value={pinned}>{t('Version {version}', { version: pinned })}</option>
            )}
          </select>
          <p class="ap-hint" id={`${id}-version-hint`}>
            {versions.error ? t('Couldn’t load the versions of this agent.') : t('New versions of the agent don’t change this step until you pin them and publish.')}
          </p>
        </div>
      )}
    </>
  );
}

/** Runs another published workflow of the workspace as one step (Z6). */
function SubworkflowFields({ i18n: { t }, step, workflows, set }: { i18n: AppI18n; step: Step; workflows: WorkflowSummary[]; set: (config: Record<string, unknown>) => void }) {
  const id = `${step.id}-sub`;
  const workflowId = typeof step.config.workflowId === 'string' ? step.config.workflowId : '';
  const version = typeof step.config.version === 'number' ? step.config.version : 0;
  const chosen = workflows.find((item) => item.id === workflowId);
  const published = workflows.filter((item) => item.latestVersion !== null);
  const input = typeof step.config.input === 'string' ? step.config.input : '';
  const update = (patch: Record<string, unknown>) => {
    const config = { ...step.config, ...patch };
    for (const key of Object.keys(patch)) if (patch[key] === undefined || patch[key] === '') delete config[key];
    set(config);
  };
  return (
    <>
      <p class="ap-hint">{t('Runs the chosen workflow as one step and passes on its outputs. It can’t contain human approvals.')}</p>
      <div class="field">
        <label class="label" for={id}>
          {t('Workflow to run')}
        </label>
        <select id={id} class="select" required value={workflowId} onChange={(event) => update({ workflowId: event.currentTarget.value, version: undefined })}>
          <option value="">{t('Choose a workflow')}</option>
          {workflowId && !chosen && <option value={workflowId}>{t('Workflow not found')}</option>}
          {published.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        {published.length === 0 && <p class="ap-hint">{t('Publish another workflow first; only published workflows can run as a step.')}</p>}
      </div>
      {workflowId && (
        <div class="field">
          <label class="label" for={`${id}-version`}>
            {t('Version')}
          </label>
          <select
            id={`${id}-version`}
            class="select"
            value={version || ''}
            aria-describedby={`${id}-version-hint`}
            onChange={(event) => update({ version: event.currentTarget.value ? Number(event.currentTarget.value) : undefined })}
          >
            <option value="">{t('Latest published when the run starts')}</option>
            {Array.from({ length: chosen?.latestVersion ?? 0 }, (_, index) => (chosen?.latestVersion ?? 0) - index).map((item) => (
              <option key={item} value={item}>
                {t('Version {version}', { version: item })}
              </option>
            ))}
            {version > (chosen?.latestVersion ?? 0) && <option value={version}>{t('Version {version}', { version })}</option>}
          </select>
          <p class="ap-hint" id={`${id}-version-hint`}>
            {t('Pin a version so new versions of that workflow don’t change this step.')}
          </p>
        </div>
      )}
      <div class="field">
        <label class="label" for={`${id}-input`}>
          {t('Input (optional)')}
        </label>
        <p class="ap-hint" id={`${id}-input-hint`}>
          {t('By default it gets the previous result. Write JSON such as {example} to choose the input.', { example: '{"topic": "{{input.topic}}"}' })}
        </p>
        <textarea
          id={`${id}-input`}
          class="textarea mono"
          rows={3}
          aria-describedby={`${id}-input-hint`}
          value={input}
          onInput={(event) => update({ input: event.currentTarget.value })}
        />
      </div>
    </>
  );
}

/** Fields for the configuration of one step, following the backend schemas. */
export function StepFields({ i18n, step, onChange, agents = [], workflows = [] }: Props & { agents?: Agent[]; workflows?: WorkflowSummary[] }) {
  const { t } = i18n;
  const text = (key: string) => (typeof step.config[key] === 'string' ? (step.config[key] as string) : '');
  const set = (key: string, value: unknown) => {
    const config = { ...step.config, [key]: value };
    if (value === undefined) delete config[key];
    onChange({ config });
  };
  const id = (name: string) => `${step.id}-${name}`;
  const field = (key: string, label: string, options: { multiline?: boolean; hint?: string; placeholder?: string; type?: 'text' | 'url'; optional?: boolean } = {}) => {
    const props = {
      id: id(key),
      value: text(key),
      placeholder: options.placeholder,
      required: !options.optional,
      'aria-describedby': options.hint ? id(`${key}-hint`) : undefined,
      onInput: (event: { currentTarget: { value: string } }) => set(key, options.optional && !event.currentTarget.value ? undefined : event.currentTarget.value),
    };
    return (
      <div class="field">
        <label class="label" for={id(key)}>
          {label}
        </label>
        {options.hint && (
          <p class="ap-hint" id={id(`${key}-hint`)}>
            {options.hint}
          </p>
        )}
        {options.multiline ? (
          <textarea class="textarea" rows={4} {...props} />
        ) : (
          <input class="input" type={(options.type ?? 'text') as 'text'} {...props} />
        )}
      </div>
    );
  };

  switch (step.type) {
    case 'trigger': {
      const event = text('event') || 'manual';
      return (
        <>
          <div class="field">
            <label class="label" for={id('event')}>
              {t('Starts')}
            </label>
            <select
              id={id('event')}
              class="select"
              value={event}
              onChange={(change) => {
                const next = change.currentTarget.value;
                const config: Record<string, unknown> = { ...step.config, event: next };
                if (next !== 'schedule') delete config.cron;
                onChange({ config });
              }}
            >
              <option value="manual">{t('When someone chooses Run')}</option>
              <option value="schedule">{t('On a schedule')}</option>
              <option value="webhook">{t('From a webhook')}</option>
            </select>
          </div>
          {event === 'schedule' &&
            field('cron', t('Schedule (cron, UTC)'), {
              placeholder: '0 9 * * 1-5',
              hint: t('Five fields: minute, hour, day of month, month, day of week. Times are UTC. Starts once the version is published.'),
            })}
          {event === 'webhook' && <p class="ap-hint">{t('Publishing gives a URL and a signing secret. The secret is shown only once.')}</p>}
          {event === 'manual' && <p class="ap-hint">{t('Starts when someone chooses Run.')}</p>}
        </>
      );
    }
    case 'agent': {
      const pinned = typeof step.config.agentId === 'string' && step.config.agentId !== '';
      return (
        <>
          <AgentPin i18n={i18n} step={step} agents={agents} set={(config) => onChange({ config })} />
          {pinned
            ? field('prompt', t('Message to the agent (optional)'), {
                multiline: true,
                optional: true,
                hint: t('By default the agent gets the previous result. Use {a} and {b} to write your own message.', {
                  a: '{{last}}',
                  b: '{{input.name}}',
                }),
              })
            : (
              <>
                {field('prompt', t('Instructions'), {
                  multiline: true,
                  hint: t('Use {a} for the previous result and {b} for a value of the run input.', {
                    a: '{{last}}',
                    b: '{{input.name}}',
                  }),
                })}
                {field('model', t('Model'), {
                  placeholder: 'subq-savant',
                  hint: t('The model id of a provider you added in Settings.'),
                })}
              </>
            )}
        </>
      );
    }
    case 'condition':
      return field('expression', t('Condition'), {
        placeholder: 'last contains "bug"',
        hint: t('Compares the previous result or the input. Examples: {a} or {b}.', {
          a: 'last contains "bug"',
          b: 'input.priority == 1',
        }),
      });
    case 'http': {
      const method = text('method') || 'GET';
      return (
        <>
          <div class="field">
            <label class="label" for={id('method')}>
              {t('Method')}
            </label>
            <select id={id('method')} class="select" value={method} onChange={(event) => set('method', event.currentTarget.value)}>
              {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </div>
          {field('url', 'URL', { type: 'url', placeholder: 'https://api.example.com/items' })}
          {method !== 'GET' && (
            <div class="field">
              <label class="label" for={id('body')}>
                {t('Body (optional)')}
              </label>
              <textarea
                id={id('body')}
                class="textarea"
                rows={3}
                value={typeof step.config.body === 'string' ? step.config.body : step.config.body === undefined ? '' : JSON.stringify(step.config.body, null, 2)}
                onInput={(event) => set('body', event.currentTarget.value || undefined)}
              />
            </div>
          )}
        </>
      );
    }
    case 'human_approval':
      return field('message', t('Question for the reviewer'), { multiline: true });
    case 'output':
      return field('name', t('Result name'), { placeholder: 'result' });
    case 'parallel':
      return <p class="ap-hint">{t('Each next step starts a branch. Branches run at the same time and must all end in the same Join step.')}</p>;
    case 'join':
      return <p class="ap-hint">{t('Waits for every branch and passes on their results as a list, in branch order.')}</p>;
    case 'subworkflow':
      return <SubworkflowFields i18n={i18n} step={step} workflows={workflows} set={(config) => onChange({ config })} />;
  }
}

/** Chooses which step runs next. Conditions always have a Yes and a No path. */
export function StepConnections({ i18n: { t }, step, steps, onChange }: Props & { steps: Step[] }) {
  if (step.type === 'output') return null;
  const targets = steps.filter((item) => item.id !== step.id && item.type !== 'trigger');
  const branches = step.type === 'condition' ? ['true', 'false'] : [];
  const rows: Connection[] =
    branches.length > 0
      ? branches.map((branch) => step.next.find((item) => item.branch === branch) ?? { to: '', branch })
      : step.next.length > 0
        ? step.next
        : [{ to: '' }];

  const update = (index: number, to: string) =>
    onChange({ next: rows.map((row, i) => (i === index ? { ...row, to } : row)).filter((row) => row.to) });
  const label = (branch?: string) =>
    branch === 'true' ? t('If yes, go to') : branch === 'false' ? t('If no, go to') : t('Then go to');
  const unused = targets.find((target) => !step.next.some((item) => item.to === target.id));

  return (
    <div class="ap-next">
      {rows.map((row, index) => (
        <div class="field" key={row.branch ?? index}>
          <label class="label" for={`${step.id}-next-${index}`}>
            {label(row.branch)}
          </label>
          <select id={`${step.id}-next-${index}`} class="select" value={row.to} onChange={(event) => update(index, event.currentTarget.value)}>
            <option value="">{t('Nothing')}</option>
            {targets.map((target) => (
              <option key={target.id} value={target.id}>
                {target.name || t(NODE_LABELS[target.type])}
              </option>
            ))}
          </select>
        </div>
      ))}
      {branches.length === 0 && step.next.length > 0 && unused && (
        <button type="button" class="btn btn-quiet btn-sm" onClick={() => onChange({ next: [...step.next, { to: unused.id }] })}>
          {step.type === 'parallel' ? t('Add a branch') : t('Add a parallel path')}
        </button>
      )}
    </div>
  );
}
