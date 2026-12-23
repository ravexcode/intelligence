import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  Bot,
  CircleCheck,
  GitFork,
  GitMerge,
  Globe,
  Hand,
  LayoutGrid,
  Maximize,
  Minus,
  MousePointer2,
  MoveUpRight,
  Play,
  Plus,
  Redo2,
  Split,
  Trash2,
  Undo2,
  UserCheck,
  Workflow,
} from 'lucide-preact';
import type { AppI18n } from '../../../i18n/app';
import type { NodeType } from '../../../lib/api';
import { arrowEnds, exitX, type Box, type Boxes, type Connection, type Point, type Step } from '../../../lib/scene';
import { NODE_LABELS } from './node-types';

const ICONS: Record<NodeType, typeof Play> = {
  trigger: Play,
  agent: Bot,
  condition: Split,
  http: Globe,
  human_approval: UserCheck,
  output: CircleCheck,
  parallel: GitFork,
  join: GitMerge,
  subworkflow: Workflow,
};
const TYPES = Object.keys(NODE_LABELS) as NodeType[];
/** Pixels the pointer moves before a click becomes a drag. */
const DRAG_START = 4;
const NUDGE = 10;

type Tool = 'select' | 'hand' | 'arrow' | NodeType;
type View = Point & { zoom: number };
type Gesture = { pointer: number; from: Point; at: Point; moved: boolean } & (
  | { kind: 'pan'; view: View }
  | { kind: 'move'; id: string }
  | { kind: 'link'; id: string; branch?: string }
);

interface Props extends Pick<AppI18n, 't'> {
  steps: Step[];
  boxes: Boxes;
  problems: Set<string>;
  selected: string;
  editable: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onSelect: (key: string) => void;
  /** Moves with the same non-empty key undo together. */
  onMove: (id: string, point: Point, key?: string) => void;
  onAdd: (type: NodeType, center: Point) => void;
  onConnect: (from: string, to: string, branch?: string) => void;
  onRemove: (key: string) => void;
  onOpen: (id: string) => void;
  onTidy: () => void;
  onUndo: () => void;
  onRedo: () => void;
}

export const edgeKey = (from: string, { to, branch }: Connection) => `${from}|${branch ?? ''}|${to}`;

const clampZoom = (zoom: number) => Math.min(3, Math.max(0.2, zoom));
const isType = (tool: Tool): tool is NodeType => Object.hasOwn(NODE_LABELS, tool);

function curve(start: Point, end: Point, sideways = false) {
  const x = (start.x + end.x) / 2;
  const y = (start.y + end.y) / 2;
  const bend = sideways ? `${x} ${start.y} ${x} ${end.y}` : `${start.x} ${y} ${end.x} ${y}`;
  return `M${start.x} ${start.y}C${bend} ${end.x} ${end.y}`;
}

/** Pills start and end the flow, a pointed box decides, the other steps are plain boxes. */
function outline(type: NodeType, { width, height }: Box, grow = 0) {
  const [left, top, right, bottom] = [-grow, -grow, width + grow, height + grow];
  if (type === 'condition') {
    const cut = Math.min(22, width / 4);
    const middle = height / 2;
    return `M${left + cut} ${top}H${right - cut}L${right + grow / 2} ${middle} ${right - cut} ${bottom}H${left + cut}L${left - grow / 2} ${middle}Z`;
  }
  const r = type === 'trigger' || type === 'output' ? (bottom - top) / 2 : 10 + grow;
  const arc = (x: number, y: number) => `A${r} ${r} 0 0 1 ${x} ${y}`;
  return `M${left + r} ${top}H${right - r}${arc(right, top + r)}V${bottom - r}${arc(right - r, bottom)}H${left + r}${arc(left, bottom - r)}V${top + r}${arc(left + r, top)}Z`;
}

/** One tab stop; the arrow keys move between its buttons. */
function Toolbar({ label, place, children }: { label: string; place: 'top' | 'bottom'; children: ComponentChildren }) {
  const bar = useRef<HTMLDivElement>(null);
  const buttons = () => [...(bar.current?.querySelectorAll('button') ?? [])];
  const activate = (active?: Element | null) =>
    buttons().forEach((button) => (button.tabIndex = button === active ? 0 : -1));
  useLayoutEffect(() => activate(buttons()[0]), []);
  return (
    <div
      ref={bar}
      class={`ap-tools ${place}`}
      role="toolbar"
      aria-label={label}
      onFocusIn={(event) => activate((event.target as Element).closest('button'))}
      onKeyDown={(event) => {
        const all = buttons();
        const index = all.indexOf(document.activeElement as HTMLButtonElement);
        const target = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: -1 }[event.key];
        if (target === undefined) return;
        event.preventDefault();
        event.stopPropagation();
        all.at(target % all.length)?.focus();
      }}
    >
      {children}
    </div>
  );
}

function ToolButton(props: {
  label: string;
  shortcut?: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ComponentChildren;
}) {
  return (
    <button
      type="button"
      aria-label={props.label}
      title={props.shortcut ? `${props.label} (${props.shortcut})` : props.label}
      aria-pressed={props.pressed}
      aria-disabled={props.disabled ? 'true' : undefined}
      aria-keyshortcuts={props.shortcut}
      onClick={() => !props.disabled && props.onClick()}
    >
      {props.children}
    </button>
  );
}

/**
 * Excalidraw-style canvas to place and connect steps. The step list offers the same changes as a form.
 * SVG elements need `tabindex` in lowercase: Preact writes the name as it is, and SVG ignores `tabIndex`.
 */
export function WorkflowCanvas({ t, steps, boxes, problems, selected, editable, ...on }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, zoom: 1 });
  const [chosen, setTool] = useState<Tool>('select');
  const [gesture, setGesture] = useState<Gesture | null>(null);
  /** First step chosen with the arrow tool. */
  const [source, setSource] = useState('');
  const tool = editable ? chosen : 'select';

  const nameOf = (step: Step) => step.name || t(NODE_LABELS[step.type]);
  const choose = (next: Tool) => {
    setTool(next);
    setSource('');
  };
  const toWorld = ({ x, y }: Point): Point => ({ x: (x - view.x) / view.zoom, y: (y - view.y) / view.zoom });
  const pointOf = (event: MouseEvent): Point => {
    const rect = svg.current!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const stepAt = (point: Point) => {
    const { x, y } = toWorld(point);
    // Later steps are drawn on top.
    return steps.findLast(({ id }) => {
      const box = boxes.get(id)!;
      return x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;
    });
  };

  const zoomAt = (factor: number, point?: Point) =>
    setView((old) => {
      const rect = svg.current!.getBoundingClientRect();
      const { x, y } = point ?? { x: rect.width / 2, y: rect.height / 2 };
      const zoom = clampZoom(old.zoom * factor);
      const scale = zoom / old.zoom;
      return { x: x - (x - old.x) * scale, y: y - (y - old.y) * scale, zoom };
    });
  const fit = (places: Boxes = boxes) => {
    const all = steps.map((step) => places.get(step.id)!);
    const { width, height } = svg.current!.getBoundingClientRect();
    if (all.length === 0) return setView({ x: width / 2, y: height / 2, zoom: 1 });
    const left = Math.min(...all.map((box) => box.x));
    const top = Math.min(...all.map((box) => box.y));
    const right = Math.max(...all.map((box) => box.x + box.width));
    const bottom = Math.max(...all.map((box) => box.y + box.height));
    // The margins leave room for the toolbars.
    const zoom = clampZoom(Math.min(1, (width - 48) / (right - left), (height - 148) / (bottom - top)));
    setView({ x: width / 2 - ((left + right) / 2) * zoom, y: height / 2 - ((top + bottom) / 2) * zoom, zoom });
  };
  useLayoutEffect(() => fit(), []);
  // Tidying moves every step, so the view follows once the new places arrive.
  const tidied = useRef(false);
  useLayoutEffect(() => {
    if (tidied.current) fit();
    tidied.current = false;
  }, [boxes]);

  const down = (event: PointerEvent) => {
    if (gesture || (event.button !== 0 && event.button !== 1)) return;
    const at = pointOf(event);
    const target = event.target as Element;
    const base = { pointer: event.pointerId, from: at, at, moved: false };
    const pan = () => setGesture({ ...base, kind: 'pan', view });
    if (event.button === 1) {
      event.preventDefault();
      return pan();
    }
    if (tool === 'hand') return pan();
    if (isType(tool)) {
      on.onAdd(tool, toWorld(at));
      return choose('select');
    }
    const id = target.closest('[data-step]')?.getAttribute('data-step');
    const handle = target.closest('[data-handle]');
    if (id && editable && (handle || tool === 'arrow')) {
      if (tool === 'arrow' && source && source !== id) {
        on.onConnect(source, id);
        return choose('select');
      }
      const branch = handle?.getAttribute('data-handle') || undefined;
      return setGesture({ ...base, kind: 'link', id, branch });
    }
    if (id) {
      on.onSelect(id);
      if (editable) setGesture({ ...base, kind: 'move', id });
      return;
    }
    on.onSelect(target.closest('[data-edge]')?.getAttribute('data-edge') ?? '');
    pan();
  };

  const move = (event: PointerEvent) => {
    if (!gesture || event.pointerId !== gesture.pointer) return;
    const at = pointOf(event);
    const moved = gesture.moved || Math.hypot(at.x - gesture.from.x, at.y - gesture.from.y) >= DRAG_START;
    if (!moved) return;
    // Capturing only now keeps plain clicks and double clicks on the step itself.
    if (!gesture.moved) svg.current!.setPointerCapture(event.pointerId);
    if (gesture.kind === 'pan') {
      setView({ ...gesture.view, x: gesture.view.x + at.x - gesture.from.x, y: gesture.view.y + at.y - gesture.from.y });
    }
    setGesture({ ...gesture, at, moved });
  };

  const dragged = (id: string): Box => {
    const box = boxes.get(id)!;
    if (gesture?.kind !== 'move' || gesture.id !== id || !gesture.moved) return box;
    return {
      ...box,
      x: Math.round(box.x + (gesture.at.x - gesture.from.x) / view.zoom),
      y: Math.round(box.y + (gesture.at.y - gesture.from.y) / view.zoom),
    };
  };

  const up = (event: PointerEvent) => {
    if (!gesture || event.pointerId !== gesture.pointer) return;
    setGesture(null);
    if (!editable) return;
    if (gesture.kind === 'move' && gesture.moved) {
      const { x, y } = dragged(gesture.id);
      on.onMove(gesture.id, { x, y });
    }
    if (gesture.kind === 'link') {
      if (gesture.moved) {
        const target = stepAt(gesture.at);
        if (target) on.onConnect(gesture.id, target.id, gesture.branch);
        choose('select');
      } else if (tool === 'arrow') {
        setSource(gesture.id);
      }
    }
  };

  const wheel = (event: WheelEvent) => {
    const zooming = event.ctrlKey || event.metaKey;
    // The page keeps its own scroll until the canvas is in use.
    if (!zooming && !svg.current!.parentElement!.contains(document.activeElement)) return;
    event.preventDefault();
    event.stopPropagation();
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
    if (zooming) return zoomAt(Math.exp(-event.deltaY * unit * 0.005), pointOf(event));
    const [x, y] = event.shiftKey && !event.deltaX ? [event.deltaY, 0] : [event.deltaX, event.deltaY];
    setView((old) => ({ ...old, x: old.x - x * unit, y: old.y - y * unit }));
  };

  // The focused step is gone after removing it, so the canvas takes the keyboard once it has rendered.
  const removed = useRef(false);
  useLayoutEffect(() => {
    if (removed.current) svg.current!.focus({ preventScroll: true });
    removed.current = false;
  }, [steps]);
  const removeSelected = () => {
    removed.current = true;
    on.onRemove(selected);
  };

  const keydown = (event: KeyboardEvent) => {
    const { key } = event;
    const run = (action: () => void) => {
      event.preventDefault();
      action();
    };
    if (event.ctrlKey || event.metaKey) {
      const letter = key.toLowerCase();
      if (!editable || (letter !== 'z' && letter !== 'y')) return;
      return run(letter === 'y' || event.shiftKey ? on.onRedo : on.onUndo);
    }
    if (event.altKey) return;
    if (key === '+' || key === '=') return run(() => zoomAt(1.2));
    if (key === '-') return run(() => zoomAt(1 / 1.2));
    if (key === '0') return run(() => fit());
    if (key === 'Escape') {
      return run(() => {
        setGesture(null);
        choose('select');
        on.onSelect('');
      });
    }

    const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
    const box = steps.some((step) => step.id === selected) ? boxes.get(selected) : undefined;
    if (arrow) {
      const [dx, dy] = arrow as [number, number];
      return run(() => {
        if (box && editable) {
          const step = event.shiftKey ? 1 : NUDGE;
          on.onMove(selected, { x: box.x + dx * step, y: box.y + dy * step }, `${selected}-move`);
        } else setView((old) => ({ ...old, x: old.x - dx * 40, y: old.y - dy * 40 }));
      });
    }

    const id = (event.target as Element).closest('[data-step]')?.getAttribute('data-step');
    if (id && (key === 'Enter' || key === ' ')) {
      return run(() => {
        if (tool !== 'arrow') return on.onOpen(id);
        if (!source) return setSource(id);
        on.onConnect(source, id);
        choose('select');
      });
    }
    if (!editable) return;
    if ((key === 'Delete' || key === 'Backspace') && selected) return run(removeSelected);
    const tools: Record<string, Tool> = { v: 'select', h: 'hand', a: 'arrow' };
    const next = tools[key.toLowerCase()] ?? TYPES[Number(key) - 1];
    if (next) run(() => choose(next));
  };

  const link = gesture?.kind === 'link' && gesture.moved ? gesture : null;
  const linkBox = link && boxes.get(link.id);
  const over = link ? stepAt(link.at)?.id : undefined;
  const hint = isType(tool)
    ? t('Choose where to place the step.')
    : tool === 'arrow'
      ? source
        ? t('Now choose the step it leads to.')
        : t('Choose the first step, then the one it leads to.')
      : '';
  const branchLabel = (branch: string) => (branch === 'true' ? t('Yes') : branch === 'false' ? t('No') : branch);

  return (
    <>
      <div class="ap-canvas" onKeyDown={keydown}>
        {editable && (
          <Toolbar label={t('Canvas tools')} place="top">
            <ToolButton label={t('Select')} shortcut="V" pressed={tool === 'select'} onClick={() => choose('select')}>
              <MousePointer2 size={17} aria-hidden="true" />
            </ToolButton>
            <ToolButton label={t('Move the view')} shortcut="H" pressed={tool === 'hand'} onClick={() => choose('hand')}>
              <Hand size={17} aria-hidden="true" />
            </ToolButton>
            <ToolButton label={t('Connect steps')} shortcut="A" pressed={tool === 'arrow'} onClick={() => choose('arrow')}>
              <MoveUpRight size={17} aria-hidden="true" />
            </ToolButton>
            <span role="separator" aria-orientation="vertical" />
            {TYPES.map((type, index) => {
              const Icon = ICONS[type];
              return (
                <ToolButton
                  key={type}
                  label={t('Add {name}', { name: t(NODE_LABELS[type]) })}
                  shortcut={String(index + 1)}
                  pressed={tool === type}
                  onClick={() => choose(type)}
                >
                  <Icon size={17} aria-hidden="true" />
                </ToolButton>
              );
            })}
            <span role="separator" aria-orientation="vertical" />
            <ToolButton label={t('Delete selection')} disabled={!selected} onClick={removeSelected}>
              <Trash2 size={17} aria-hidden="true" />
            </ToolButton>
          </Toolbar>
        )}

        <svg
          ref={svg}
          class={gesture?.kind === 'pan' && gesture.moved ? 'panning' : isType(tool) || tool === 'arrow' ? 'placing' : ''}
          role="group"
          aria-label={t('Workflow canvas')}
          aria-describedby="canvas-help"
          tabindex={0}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => setGesture(null)}
          onWheel={wheel}
          onDblClick={(event) => {
            const id = (event.target as Element).closest('[data-step]')?.getAttribute('data-step');
            if (id && tool === 'select') on.onOpen(id);
          }}
        >
          <defs>
            <pattern id="ap-dots" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform={`translate(${view.x} ${view.y}) scale(${view.zoom})`}>
              <circle class="dot" cx="1" cy="1" r="1" />
            </pattern>
            <marker id="ap-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto">
              <path d="M0 0 8 4 0 8Z" />
            </marker>
          </defs>
          <rect width="100%" height="100%" fill="url(#ap-dots)" />
          <g transform={`translate(${view.x} ${view.y}) scale(${view.zoom})`}>
            {steps.flatMap((step) =>
              step.next.map((item) => {
                if (!boxes.has(item.to)) return null;
                const { start, end, sideways } = arrowEnds(dragged(step.id), dragged(item.to), item.branch);
                const key = edgeKey(step.id, item);
                const path = curve(start, end, sideways);
                return (
                  <g key={key} data-edge={key} class={`edge${selected === key ? ' selected' : ''}`}>
                    <path class="hit" d={path} />
                    <path class="line" d={path} marker-end="url(#ap-arrow)" />
                    {item.branch && (
                      <text class="branch" x={(start.x + end.x) / 2} y={(start.y + end.y) / 2 + 4}>
                        {branchLabel(item.branch)}
                      </text>
                    )}
                  </g>
                );
              }),
            )}
            {steps.map((step) => {
              const box = dragged(step.id);
              const type = t(NODE_LABELS[step.type]);
              const name = nameOf(step);
              const middle = box.height / 2;
              const limit = Math.max(4, Math.floor(box.width / 8.3));
              const state = `${problems.has(step.id) ? ' problem' : ''}${selected === step.id ? ' selected' : ''}${
                over === step.id || source === step.id ? ' target' : ''
              }`;
              return (
                <g
                  key={step.id}
                  data-step={step.id}
                  class={`node ${step.type}${state}`}
                  transform={`translate(${box.x} ${box.y})`}
                  role="button"
                  tabindex={0}
                  aria-label={name === type ? type : `${type}: ${name}`}
                  aria-pressed={selected === step.id}
                  onFocus={() => on.onSelect(step.id)}
                >
                  <path class="ring" d={outline(step.type, box, 5)} />
                  <path class="shape" d={outline(step.type, box)} />
                  <text class="name" x={box.width / 2} y={middle + (name === type ? 5 : -4)}>
                    {name.length > limit ? `${name.slice(0, limit - 1)}…` : name}
                  </text>
                  {name !== type && (
                    <text class="type" x={box.width / 2} y={middle + 14}>
                      {type}
                    </text>
                  )}
                  {editable &&
                    step.type !== 'output' &&
                    (step.type === 'condition' ? ['true', 'false'] : ['']).map((branch) => (
                      <g key={branch} class="handle" data-handle={branch} transform={`translate(${exitX(box, branch) - box.x} ${box.height})`}>
                        <circle class="dot-hit" r="13" />
                        <circle class="knob" r="5.5" />
                        {branch && !step.next.some((item) => item.branch === branch) && (
                          <text class="branch" y="22">
                            {branchLabel(branch)}
                          </text>
                        )}
                      </g>
                    ))}
                </g>
              );
            })}
            {link && linkBox && (
              <g class="edge draft">
                <path
                  class="line"
                  d={curve({ x: exitX(linkBox, link.branch), y: linkBox.y + linkBox.height }, toWorld(link.at))}
                  marker-end="url(#ap-arrow)"
                />
              </g>
            )}
          </g>
        </svg>

        <Toolbar label={t('Canvas view')} place="bottom">
          <ToolButton label={t('Zoom out')} shortcut="-" onClick={() => zoomAt(1 / 1.2)}>
            <Minus size={16} aria-hidden="true" />
          </ToolButton>
          <ToolButton label={t('Fit to view')} shortcut="0" onClick={() => fit()}>
            <Maximize size={16} aria-hidden="true" />
          </ToolButton>
          <ToolButton label={t('Zoom in')} shortcut="+" onClick={() => zoomAt(1.2)}>
            <Plus size={16} aria-hidden="true" />
          </ToolButton>
          {editable && (
            <>
              <span role="separator" aria-orientation="vertical" />
              <ToolButton label={t('Undo')} shortcut="Control+Z" disabled={!on.canUndo} onClick={on.onUndo}>
                <Undo2 size={16} aria-hidden="true" />
              </ToolButton>
              <ToolButton label={t('Redo')} shortcut="Control+Shift+Z" disabled={!on.canRedo} onClick={on.onRedo}>
                <Redo2 size={16} aria-hidden="true" />
              </ToolButton>
              <ToolButton
                label={t('Tidy up')}
                onClick={() => {
                  tidied.current = true;
                  on.onTidy();
                }}
              >
                <LayoutGrid size={16} aria-hidden="true" />
              </ToolButton>
            </>
          )}
        </Toolbar>
      </div>
      <p class="ap-hint" id="canvas-help" role="status">
        {hint ||
          (editable &&
            t(
              'Drag a step to move it, or drag its lower dot to connect it. Double-click to edit. Arrow keys move the selected step and Delete removes it.',
            ))}
      </p>
    </>
  );
}
