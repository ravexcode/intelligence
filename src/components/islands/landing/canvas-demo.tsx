import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { CircleCheck, Link2, RotateCcw, Trash2 } from 'lucide-preact';

import { appI18n, type LangProps } from '../../../i18n/app';
import {
  ADD_STEP_EVENT,
  CANVAS,
  MAX_STEPS,
  NODE,
  addStep,
  connect,
  disconnectEdge,
  edgeLine,
  moveStep,
  paletteType,
  removeStep,
  starterCanvas,
  validateSteps,
  type CanvasDemo,
  type Problem,
} from '../../../lib/landing-demo';
import type { NodeType } from '../../../lib/api';
import type { Point, Step } from '../../../lib/scene';
import { NODE_LABELS } from '../app/node-types';
import { PROBLEMS } from '../app/problems';
import { DemoTag, useHydrated } from './demo-ui';

/** Pixels the pointer moves before a press becomes a drag. */
const DRAG_START = 4;
const NUDGE = 10;

type Drag = { id: string; pointer: number; from: Point; origin: Point; moved: boolean };

const edgeId = (from: string, to: string, branch?: string) => `${from}|${branch ?? ''}|${to}`;

/** Same outlines as the editor: pills start and end, a pointed box decides, the rest are boxes. */
function outline(type: NodeType) {
  const { width: w, height: h } = NODE;
  if (type === 'condition') return `M16 0H${w - 16}L${w} ${h / 2} ${w - 16} ${h}H16L0 ${h / 2}Z`;
  const r = type === 'trigger' || type === 'output' ? h / 2 : 8;
  return `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`;
}

/** Errors on the shape: move steps, draw arrows and validate, all in the browser. */
export default function LandingCanvas({ lang = 'en' }: Partial<LangProps>) {
  const { t } = appI18n(lang);
  const hydrated = useHydrated();
  const help = useId();
  const svg = useRef<SVGSVGElement>(null);
  const [canvas, setCanvas] = useState<CanvasDemo>(starterCanvas);
  const [selected, setSelected] = useState('');
  const [linking, setLinking] = useState(false);
  const [source, setSource] = useState('');
  const [message, setMessage] = useState('');
  /** Problems of the last validation; null after any change. */
  const [result, setResult] = useState<Problem[] | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const latest = useRef(canvas);
  latest.current = canvas;

  const nameOf = (step?: Step) => (step ? t(NODE_LABELS[step.type]) : '');
  const stepOf = (id: string) => canvas.steps.find((step) => step.id === id);

  const change = (next: CanvasDemo, note = '') => {
    setMessage(note);
    if (next === latest.current) return;
    latest.current = next;
    setCanvas(next);
    setResult(null);
  };

  useEffect(() => {
    const add = (event: Event) => {
      // D1: validate the detail against PALETTE and drop unknown events.
      const type = paletteType((event as CustomEvent<unknown>).detail);
      if (!type) return;
      const next = addStep(latest.current, type);
      if (next === latest.current) return setMessage(t('The example canvas holds up to {count} steps.', { count: MAX_STEPS }));
      change(next, t('{name} added to the canvas.', { name: t(NODE_LABELS[type]) }));
      setSelected(next.steps.at(-1)!.id);
    };
    window.addEventListener(ADD_STEP_EVENT, add);
    return () => window.removeEventListener(ADD_STEP_EVENT, add);
  }, [lang]);

  const stopLinking = () => {
    setLinking(false);
    setSource('');
  };

  const pick = (id: string) => {
    if (!source) return setSource(id);
    const next = connect(canvas, source, id);
    change(
      next,
      next === canvas
        ? t('That arrow is not allowed: an Output ends the flow and nothing leads into Start.')
        : t('Arrow added from {from} to {to}.', { from: nameOf(stepOf(source)), to: nameOf(stepOf(id)) }),
    );
    stopLinking();
  };

  const removeSelected = () => {
    if (!selected) return;
    const [from, branch, to] = selected.split('|');
    if (to !== undefined) change(disconnectEdge(canvas, from!, to, branch || undefined), t('Arrow removed.'));
    else change(removeStep(canvas, selected), t('{name} removed.', { name: nameOf(stepOf(selected)) }));
    setSelected('');
    svg.current?.focus({ preventScroll: true });
  };

  const scale = () => CANVAS.width / (svg.current?.getBoundingClientRect().width || CANVAS.width);

  const down = (event: PointerEvent, id: string) => {
    if (!hydrated || event.button !== 0) return;
    if (linking) return pick(id);
    setSelected(id);
    setDrag({ id, pointer: event.pointerId, from: { x: event.clientX, y: event.clientY }, origin: canvas.points[id]!, moved: false });
  };
  const move = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const dx = event.clientX - drag.from.x;
    const dy = event.clientY - drag.from.y;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_START) return;
    if (!drag.moved) {
      svg.current?.setPointerCapture(event.pointerId);
      setDrag({ ...drag, moved: true });
    }
    const factor = scale();
    change(moveStep(latest.current, drag.id, { x: drag.origin.x + dx * factor, y: drag.origin.y + dy * factor }));
  };
  const up = (event: PointerEvent) => {
    if (drag && event.pointerId === drag.pointer) setDrag(null);
  };

  const keydown = (event: KeyboardEvent) => {
    const { key } = event;
    const run = (action: () => void) => {
      event.preventDefault();
      action();
    };
    if (key === 'Escape') {
      return run(() => {
        stopLinking();
        setSelected('');
        setMessage('');
      });
    }
    // Only the drawing takes the remaining keys; the toolbar keeps its own.
    if (!svg.current?.contains(event.target as Node)) return;
    const id = (event.target as Element).closest('[data-step]')?.getAttribute('data-step');
    if (id && (key === 'Enter' || key === ' ')) {
      return run(() => {
        if (linking) return pick(id);
        setLinking(true);
        setSource(id);
      });
    }
    if ((key === 'Delete' || key === 'Backspace') && selected) return run(removeSelected);
    const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
    const point = id && canvas.points[id];
    if (arrow && point) {
      const step = event.shiftKey ? 1 : NUDGE;
      run(() => change(moveStep(canvas, id, { x: point.x + arrow[0]! * step, y: point.y + arrow[1]! * step })));
    }
  };

  const validate = () => {
    const problems = validateSteps(canvas.steps);
    setResult(problems);
    setMessage(
      problems.length === 0
        ? t('Valid graph. It can be published.')
        : t('{count} problems found.', { count: problems.length }),
    );
  };

  const flagged = new Set(result?.map((problem) => problem.id));
  const hint = linking
    ? source
      ? t('Now choose the step it leads to.')
      : t('Choose the first step, then the one it leads to.')
    : message ||
      t('Drag a step or use the arrow keys to move it. Enter on a step starts an arrow from it.');
  const branchLabel = (branch?: string) => (branch === 'true' ? t('Yes') : branch === 'false' ? t('No') : '');
  const focusable = hydrated ? 0 : undefined;

  return (
    <div class="ld-canvas" onKeyDown={keydown}>
      <div class="ld-canvas-head">
        <DemoTag t={t} />
        <code>POST /validate</code>
      </div>
      <svg
        ref={svg}
        viewBox={`0 0 ${CANVAS.width} ${CANVAS.height}`}
        role="group"
        aria-label={t('Example canvas')}
        aria-describedby={help}
        tabindex={focusable}
        class={linking ? 'linking' : ''}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        <defs>
          <marker id={`${help}-arrow`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 0 8 4 0 8Z" />
          </marker>
        </defs>
        {canvas.steps.flatMap((step) =>
          step.next.map((link) => {
            const from = canvas.points[step.id];
            const to = canvas.points[link.to];
            if (!from || !to) return null;
            const key = edgeId(step.id, link.to, link.branch);
            const { start, end } = edgeLine(from, to);
            const label = branchLabel(link.branch);
            return (
              <g
                key={key}
                class={`edge${selected === key ? ' selected' : ''}`}
                role="button"
                tabindex={focusable}
                aria-label={t('Arrow from {from} to {to}', { from: nameOf(step), to: nameOf(stepOf(link.to)) }) + (label ? ` (${label})` : '')}
                aria-pressed={selected === key}
                onFocus={() => setSelected(key)}
                onPointerDown={() => hydrated && setSelected(key)}
              >
                <line class="hit" x1={start.x} y1={start.y} x2={end.x} y2={end.y} />
                <line class="line" x1={start.x} y1={start.y} x2={end.x} y2={end.y} marker-end={`url(#${help}-arrow)`} />
                {label && (
                  <text x={(start.x + end.x) / 2} y={(start.y + end.y) / 2 - 4}>
                    {label}
                  </text>
                )}
              </g>
            );
          }),
        )}
        {canvas.steps.map((step) => {
          const point = canvas.points[step.id]!;
          const name = nameOf(step);
          const state = `${flagged.has(step.id) ? ' problem' : ''}${selected === step.id ? ' selected' : ''}${source === step.id ? ' source' : ''}`;
          return (
            <g
              key={step.id}
              data-step={step.id}
              class={`node ${step.type}${state}`}
              transform={`translate(${point.x} ${point.y})`}
              role="button"
              tabindex={focusable}
              aria-label={flagged.has(step.id) ? `${name}: ${t('has a problem')}` : name}
              aria-pressed={selected === step.id}
              onFocus={() => setSelected(step.id)}
              onPointerDown={(event) => down(event, step.id)}
            >
              <path class="shape" d={outline(step.type)} />
              <text x={NODE.width / 2} y={NODE.height / 2 + 4}>
                {name}
              </text>
            </g>
          );
        })}
      </svg>

      <p class="ld-hint" id={help} role="status">
        {hint}
      </p>

      {result && result.length > 0 && (
        <ul class="ld-problems" aria-label={t('Problems')}>
          {result.map((problem, index) => (
            <li key={`${problem.code}-${problem.id}-${index}`}>
              <code>{problem.code}</code>
              <span>
                {t(PROBLEMS[problem.code] ?? problem.code)}
                {problem.id !== 'graph' && ` · ${nameOf(stepOf(problem.id))}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      {result && result.length === 0 && (
        <p class="ld-valid">
          <CircleCheck size={15} aria-hidden="true" />
          {t('Valid graph')}
        </p>
      )}

      <div class="ld-actions" role="toolbar" aria-label={t('Canvas tools')}>
        <button type="button" class="btn btn-ghost" aria-pressed={linking} disabled={!hydrated} onClick={() => (linking ? stopLinking() : setLinking(true))}>
          <Link2 size={15} aria-hidden="true" />
          {t('Connect steps')}
        </button>
        <button type="button" class="btn btn-ghost" disabled={!hydrated} onClick={validate}>
          <CircleCheck size={15} aria-hidden="true" />
          {t('Validate')}
        </button>
        <button type="button" class="btn btn-icon" aria-label={t('Delete selection')} title={t('Delete selection')} disabled={!hydrated || !selected} onClick={removeSelected}>
          <Trash2 size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          class="btn btn-icon"
          aria-label={t('Reset the example')}
          title={t('Reset the example')}
          disabled={!hydrated}
          onClick={() => {
            stopLinking();
            setSelected('');
            change(starterCanvas(), t('Example reset.'));
          }}
        >
          <RotateCcw size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
