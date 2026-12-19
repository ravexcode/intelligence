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

/** Rebuilds the scene, keeping positions, styles and free drawings of the previous one. */
export function buildScene(steps: Step[], previous?: Scene | null): Scene {
  const old = previous?.elements.filter((element) => !element.isDeleted) ?? [];
  const oldById = new Map(old.map((element) => [element.id, element]));
  const replaced = new Set(old.filter(isStep).map((element) => element.id));
  const points = layoutSteps(steps);
  const ids = new Set(steps.map((step) => step.id));

  const base = { angle: 0, strokeColor: '#1e1e1e', backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 2, strokeStyle: 'solid', roughness: 0, opacity: 100, groupIds: [], isDeleted: false };
  const boxes = new Map<string, { x: number; y: number; width: number; height: number }>();
  const shapes: SceneElement[] = [];
  const texts: SceneElement[] = [];

  for (const step of steps) {
    const before = oldById.get(step.id);
    const point = points.get(step.id) as Point;
    const box = {
      x: typeof before?.x === 'number' ? before.x : point.x,
      y: typeof before?.y === 'number' ? before.y : point.y,
      width: typeof before?.width === 'number' ? before.width : NODE_WIDTH,
      height: typeof before?.height === 'number' ? before.height : NODE_HEIGHT,
    };
    boxes.set(step.id, box);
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
        const start = { x: a.x + a.width / 2, y: a.y + a.height };
        const end = { x: b.x + b.width / 2, y: b.y };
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
