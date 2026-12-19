import type { AppI18n } from '../../../i18n/app';
import type { Connection, Step } from '../../../lib/scene';
import { NODE_LABELS } from './node-types';

type Change = (patch: Partial<Step>) => void;
interface Props {
  i18n: AppI18n;
  step: Step;
  onChange: Change;
}

/** Fields for the configuration of one step, following the backend schemas. */
export function StepFields({ i18n: { t }, step, onChange }: Props) {
  const text = (key: string) => (typeof step.config[key] === 'string' ? (step.config[key] as string) : '');
  const set = (key: string, value: unknown) => {
    const config = { ...step.config, [key]: value };
    if (value === undefined) delete config[key];
    onChange({ config });
  };
  const id = (name: string) => `${step.id}-${name}`;
  const field = (key: string, label: string, options: { multiline?: boolean; hint?: string; placeholder?: string; type?: 'text' | 'url' } = {}) => {
    const props = {
      id: id(key),
      value: text(key),
      placeholder: options.placeholder,
      required: true,
      'aria-describedby': options.hint ? id(`${key}-hint`) : undefined,
      onInput: (event: { currentTarget: { value: string } }) => set(key, event.currentTarget.value),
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
    case 'trigger':
      return text('event') && text('event') !== 'manual' ? (
        <p class="ap-hint">{t('Start event: {event}', { event: text('event') })}</p>
      ) : (
        <p class="ap-hint">{t('Starts when someone chooses Run.')}</p>
      );
    case 'agent':
      return (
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
      );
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
          {t('Add a parallel path')}
        </button>
      )}
    </div>
  );
}
