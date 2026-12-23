/**
 * Converts between the step list of the editor and the Excalidraw scene the
 * backend compiles. Shapes carry `customData.nodeType` and `customData.config`,
 * the step name is a text bound to its shape, and arrows are the connections.
 */
import type { NodeType, Scene, SceneElement } from './api';

export type Connection = { to: string; branch?: string };
export type Step = {
  id: string;
  type: NodeType;
  name: string;
  config: Record<string, unknown>;
  next: Connection[];
};
export type Point = { x: number; y: number };
export type Box = Point & { width: number; height: number };
export type Boxes = Map<string, Box>;

export const NODE_WIDTH = 200;
export const NODE_HEIGHT = 64;
const COLUMN = NODE_WIDTH + 40;
const ROW = NODE_HEIGHT + 56;

const SHAPES: Record<NodeType, string> = {
  trigger: 'ellipse',
  agent: 'rectangle',
  condition: 'diamond',
  http: 'rectangle',
  human_approval: 'rectangle',
  output: 'ellipse',
  parallel: 'rectangle',
  join: 'rectangle',
  subworkflow: 'rectangle',
};
const isShape = (element: SceneElement) => ['rectangle', 'diamond', 'ellipse'].includes(element.type);
const nodeType = (element: SceneElement) => element.customData?.nodeType as NodeType | undefined;
const isStep = (element: SceneElement) =>
  !element.isDeleted && isShape(element) && Object.hasOwn(SHAPES, nodeType(element) ?? '');

export const newId = () => crypto.randomUUID().replaceAll('-', '').slice(0, 16);

export function starterSteps(names: { trigger: string; agent: string; output: string }): Step[] {
  const [trigger, agent, output] = [newId(), newId(), newId()] as [string, string, string];
  return [
    { id: trigger, type: 'trigger', name: names.trigger, config: { event: 'manual' }, next: [{ to: agent }] },
    { id: agent, type: 'agent', name: names.agent, config: { prompt: '', model: '' }, next: [{ to: output }] },
    { id: output, type: 'output', name: names.output, config: { name: 'result' }, next: [] },
  ];
}

export function parseScene(scene: Scene): Step[] {
  const live = scene.elements.filter((element) => !element.isDeleted);
  const shapes = live.filter(isStep);
  const ids = new Set(shapes.map((shape) => shape.id));
  return shapes.map((shape) => ({
    id: shape.id,
    type: nodeType(shape) as NodeType,
    name: live
      .filter((element) => element.type === 'text' && element.containerId === shape.id)
      .map((element) => element.text ?? '')
      .join('\n')
      .trim(),
    config: { ...(shape.customData?.config as Record<string, unknown> | undefined) },
    next: live.flatMap((arrow) => {
      const to = arrow.endBinding?.elementId;
      if (arrow.type !== 'arrow' || arrow.startBinding?.elementId !== shape.id || !to || !ids.has(to)) return [];
      const branch = arrow.customData?.branch;
      return [{ to, ...(typeof branch === 'string' && branch ? { branch } : {}) }];
    }),
  }));
}

/** Places each step one row below the deepest step that leads to it. */
export function layoutSteps(steps: Step[]): Map<string, Point> {
  const depth = new Map(steps.map((step) => [step.id, 0]));
  // A path cannot be longer than the number of steps, so cycles stop here too.
  for (let pass = 1; pass < steps.length; pass++) {
    let changed = false;
    for (const step of steps) {
      for (const { to } of step.next) {
        const wanted = Math.min((depth.get(step.id) ?? 0) + 1, steps.length - 1);
        if (depth.has(to) && (depth.get(to) ?? 0) < wanted) {
          depth.set(to, wanted);
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  const rows = new Map<number, string[]>();
  for (const step of steps) {
    const row = depth.get(step.id) ?? 0;
    rows.set(row, [...(rows.get(row) ?? []), step.id]);
  }
  const widest = Math.max(1, ...[...rows.values()].map((row) => row.length));
  const points = new Map<string, Point>();
  for (const [row, ids] of rows) {
    ids.forEach((id, index) => {
      points.set(id, { x: (index + (widest - ids.length) / 2) * COLUMN, y: row * ROW });
    });
  }
  return points;
}

/** Where each step is drawn: its place in the scene, or an automatic one when it has none. */
export function stepBoxes(steps: Step[], scene?: Scene | null): Boxes {
  const drawn = new Map(scene?.elements.filter((element) => !element.isDeleted).map((element) => [element.id, element]));
  const points = layoutSteps(steps);
  const pick = (value: unknown, fallback: number) => (typeof value === 'number' ? value : fallback);
  return new Map(
    steps.map((step) => {
      const element = drawn.get(step.id);
      const point = points.get(step.id) as Point;
      return [
        step.id,
        {
          x: pick(element?.x, point.x),
          y: pick(element?.y, point.y),
          width: pick(element?.width, NODE_WIDTH),
          height: pick(element?.height, NODE_HEIGHT),
        },
      ];
    }),
  );
}

/** Horizontal place of a connection on the edge of its step; Yes and No leave from different points. */
export const exitX = (box: Box, branch?: string) =>
  box.x + box.width * (branch === 'true' ? 0.3 : branch === 'false' ? 0.7 : 0.5);

/** End points of an arrow. It leaves sideways when the target is beside the step, not below it. */
export function arrowEnds(a: Box, b: Box, branch?: string): { start: Point; end: Point; sideways: boolean } {
  const below = b.y >= a.y + a.height;
  const right = b.x >= a.x + a.width;
  if (!below && (right || b.x + b.width <= a.x)) {
    return {
      start: { x: right ? a.x + a.width : a.x, y: a.y + a.height / 2 },
      end: { x: right ? b.x : b.x + b.width, y: b.y + b.height / 2 },
      sideways: true,
    };
  }
  return {
    start: { x: exitX(a, branch), y: below ? a.y + a.height : a.y },
    end: { x: b.x + b.width / 2, y: below ? b.y : b.y + b.height },
    sideways: false,
  };
}

/** Adds a connection, or returns the same list when the two steps cannot be connected. */
export function connectSteps(steps: Step[], from: string, to: string, branch?: string): Step[] {
  const source = steps.find((step) => step.id === from);
  const target = steps.find((step) => step.id === to);
  if (!source || !target || from === to || source.type === 'output' || target.type === 'trigger') return steps;
  let next: Connection[];
  if (source.type === 'condition') {
    const path = branch ?? ['true', 'false'].find((value) => !source.next.some((item) => item.branch === value));
    if (!path || source.next.some((item) => item.branch === path && item.to === to)) return steps;
    next = [...source.next.filter((item) => item.branch !== path), { to, branch: path }];
  } else {
    if (source.next.some((item) => item.to === to)) return steps;
    next = [...source.next, { to }];
  }
  return steps.map((step) => (step === source ? { ...step, next } : step));
}

/** Rebuilds the scene, keeping styles and free drawings of the previous one, and positions unless `boxes` has them. */
export function buildScene(steps: Step[], previous?: Scene | null, boxes: Boxes = stepBoxes(steps, previous)): Scene {
  const old = previous?.elements.filter((element) => !element.isDeleted) ?? [];
  const oldById = new Map(old.map((element) => [element.id, element]));
  const replaced = new Set(old.filter(isStep).map((element) => element.id));
  const ids = new Set(steps.map((step) => step.id));

  const base = { angle: 0, strokeColor: '#1e1e1e', backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 2, strokeStyle: 'solid', roughness: 0, opacity: 100, groupIds: [], isDeleted: false };
  const shapes: SceneElement[] = [];
  const texts: SceneElement[] = [];

  for (const step of steps) {
    const before = oldById.get(step.id);
    const box = boxes.get(step.id) as Box;
    const textId = `${step.id}-name`;
    shapes.push({
      ...base,
      ...before,
      ...box,
      id: step.id,
      type: before?.type ?? SHAPES[step.type],
      boundElements: step.name ? [{ id: textId, type: 'text' }] : [],
      customData: { ...before?.customData, nodeType: step.type, config: step.config },
    });
    if (step.name) {
      texts.push({
        ...base,
        id: textId,
        type: 'text',
        x: box.x + 10,
        y: box.y + box.height / 2 - 10,
        width: box.width - 20,
        height: 20,
        text: step.name,
        originalText: step.name,
        fontSize: 16,
        fontFamily: 2,
        textAlign: 'center',
        verticalAlign: 'middle',
        containerId: step.id,
      });
    }
  }

  const arrows = steps.flatMap((step) =>
    step.next
      .filter(({ to }) => ids.has(to))
      .map(({ to, branch }): SceneElement => {
        const a = boxes.get(step.id)!;
        const b = boxes.get(to)!;
        const { start, end } = arrowEnds(a, b, branch);
        return {
          ...base,
          id: `${step.id}-${branch ?? 'next'}-${to}`,
          type: 'arrow',
          ...start,
          width: Math.abs(end.x - start.x),
          height: Math.abs(end.y - start.y),
          points: [
            [0, 0],
            [end.x - start.x, end.y - start.y],
          ],
          startBinding: { elementId: step.id, focus: 0, gap: 4 },
          endBinding: { elementId: to, focus: 0, gap: 4 },
          endArrowhead: 'arrow',
          ...(branch ? { customData: { branch } } : {}),
        };
      }),
  );

  // Arrows are rebuilt from the steps; a loose arrow would fail to compile.
  const drawings = old.filter(
    (element) =>
      element.type !== 'arrow' &&
      !replaced.has(element.id) &&
      !(element.type === 'text' && element.containerId && replaced.has(element.containerId)),
  );
  return { type: 'excalidraw', version: 2, elements: [...drawings, ...shapes, ...texts, ...arrows] };
}
