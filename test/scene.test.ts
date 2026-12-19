import { describe, expect, it } from '@jest/globals';
import { webcrypto } from 'node:crypto';
import { buildScene, layoutSteps, parseScene, starterSteps, type Step } from '../src/lib/scene';
import { safeNext } from '../src/lib/session';

Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });

const branching: Step[] = [
  { id: 'a', type: 'trigger', name: 'Start', config: { event: 'manual' }, next: [{ to: 'b' }] },
  { id: 'b', type: 'condition', name: 'Bug?', config: { expression: 'last contains "bug"' }, next: [{ to: 'c', branch: 'true' }, { to: 'd', branch: 'false' }] },
  { id: 'c', type: 'human_approval', name: 'Review', config: { message: 'Ok?' }, next: [{ to: 'd' }] },
  { id: 'd', type: 'output', name: 'End', config: { name: 'result' }, next: [] },
];

describe('workflow scene', () => {
  it('survives a round trip through Excalidraw', () => {
    expect(parseScene(buildScene(branching))).toEqual(branching);
  });

  it('keeps positions and free drawings, and drops what was deleted', () => {
    const scene = buildScene(branching);
    const moved = scene.elements.find((element) => element.id === 'a')!;
    moved.x = 999;
    scene.elements.push({ id: 'note', type: 'freedraw' });
    const next = buildScene(
      branching.filter((step) => step.id !== 'c').map((step) => ({ ...step, next: step.next.filter((item) => item.to !== 'c') })),
      scene,
    );
    expect(next.elements.find((element) => element.id === 'a')?.x).toBe(999);
    expect(next.elements.some((element) => element.id === 'note')).toBe(true);
    expect(next.elements.some((element) => element.id === 'c' || element.containerId === 'c')).toBe(false);
  });

  it('places steps below the ones that lead to them, even with a cycle', () => {
    const points = layoutSteps(branching);
    expect(points.get('d')!.y).toBeGreaterThan(points.get('c')!.y);
    expect(layoutSteps([{ ...branching[0]!, next: [{ to: 'b' }] }, { ...branching[1]!, next: [{ to: 'a' }] }]).size).toBe(2);
  });

  it('starts with a connected trigger, agent and output', () => {
    const steps = starterSteps({ trigger: 'S', agent: 'A', output: 'O' });
    expect(steps.map((step) => step.type)).toEqual(['trigger', 'agent', 'output']);
    expect(steps[0]!.next[0]!.to).toBe(steps[1]!.id);
  });
});

describe('safeNext', () => {
  it('only returns paths inside the app', () => {
    const origin = 'https://subq.dev';
    expect(safeNext('/es/dashboard/runs?id=1', origin)).toBe('/es/dashboard/runs?id=1');
    for (const bad of [null, 'https://evil.test/dashboard', '//evil.test/dashboard', '/\\evil.test/dashboard', '/auth/signin', '/dashboard/../auth/signin']) {
      expect(safeNext(bad, origin)).toBeNull();
    }
  });
});
