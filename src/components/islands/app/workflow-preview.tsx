import type { AppI18n } from '../../../i18n/app';
import { NODE_HEIGHT, NODE_WIDTH, layoutSteps, type Step } from '../../../lib/scene';
import { NODE_LABELS } from './node-types';

const PAD = 12;

/** Diagram of the steps. The step list next to it carries the same information as text. */
export function WorkflowPreview({ t, steps, problems }: { steps: Step[]; problems: Set<string> } & Pick<AppI18n, 't'>) {
  const points = layoutSteps(steps);
  const all = [...points.values()];
  const width = Math.max(0, ...all.map((point) => point.x)) + NODE_WIDTH + PAD * 2;
  const height = Math.max(0, ...all.map((point) => point.y)) + NODE_HEIGHT + PAD * 2;
  return (
    <svg class="ap-preview" viewBox={`0 0 ${width} ${height}`} style={{ maxWidth: `${width}px` }} role="img" aria-label={t('Workflow diagram')}>
      <defs>
        <marker id="ap-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto">
          <path d="M0 0 8 4 0 8Z" />
        </marker>
      </defs>
      <g transform={`translate(${PAD} ${PAD})`}>
        {steps.flatMap((step) =>
          step.next.map(({ to, branch }) => {
            const a = points.get(step.id);
            const b = points.get(to);
            if (!a || !b) return null;
            const x1 = a.x + NODE_WIDTH / 2;
            const y1 = a.y + NODE_HEIGHT;
            const x2 = b.x + NODE_WIDTH / 2;
            const y2 = b.y - 3;
            const middle = (y1 + y2) / 2;
            return (
              <g key={`${step.id}-${branch ?? ''}-${to}`}>
                <path class="edge" d={`M${x1} ${y1}C${x1} ${middle} ${x2} ${middle} ${x2} ${y2}`} marker-end="url(#ap-arrow)" />
                {branch && (
                  <text class="branch" x={(x1 + x2) / 2 + 8} y={middle + 4}>
                    {branch === 'true' ? t('Yes') : branch === 'false' ? t('No') : branch}
                  </text>
                )}
              </g>
            );
          }),
        )}
        {steps.map((step) => {
          const point = points.get(step.id)!;
          const type = t(NODE_LABELS[step.type]);
          const name = step.name || type;
          return (
            <g key={step.id} class={`node ${step.type}${problems.has(step.id) ? ' problem' : ''}`} transform={`translate(${point.x} ${point.y})`}>
              <rect width={NODE_WIDTH} height={NODE_HEIGHT} rx={step.type === 'trigger' || step.type === 'output' ? NODE_HEIGHT / 2 : 10} />
              <text class="name" x={NODE_WIDTH / 2} y={name === type ? 37 : 28}>
                {name.length > 24 ? `${name.slice(0, 23)}…` : name}
              </text>
              {name !== type && (
                <text class="type" x={NODE_WIDTH / 2} y="46">
                  {type}
                </text>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
