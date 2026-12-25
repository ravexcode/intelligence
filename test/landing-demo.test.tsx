import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import {
  ADD_STEP_EVENT,
  CANVAS,
  MAX_STEPS,
  NODE,
  RESUME_STEPS,
  addStep,
  approveRun,
  approvedRunEvents,
  callModel,
  clampPoint,
  connect,
  decide,
  disconnect,
  disconnectEdge,
  edgeLine,
  editDraft,
  isActive,
  moveStep,
  pausedRun,
  publish,
  reconnect,
  rejectRun,
  removeStep,
  restartWorker,
  settleRun,
  startBudget,
  startResume,
  startRun,
  startVersionRun,
  startVersions,
  starterCanvas,
  streamAt,
  tickResume,
  tickRun,
  tickStream,
  usd,
  validateSteps,
  waitingDecision,
  type ResumeDemo,
} from '../src/lib/landing-demo';
import type { Step } from '../src/lib/scene';
import LandingRun from '../src/components/islands/landing/run-demo';
import LandingCanvas from '../src/components/islands/landing/canvas-demo';
import LandingStream from '../src/components/islands/landing/stream-demo';

describe('example run', () => {
  it('pauses at the approval with the first three steps done', () => {
    const run = pausedRun();
    expect(run.status).toBe('WAITING_APPROVAL');
    expect(run.steps).toEqual({
      start: 'SUCCEEDED',
      summarize: 'SUCCEEDED',
      'is-bug': 'SUCCEEDED',
      approve: 'RUNNING',
      post: 'PENDING',
      result: 'PENDING',
    });
    expect(run.events).toEqual([
      'run.started',
      'step.started',
      'step.succeeded',
      'step.started',
      'step.succeeded',
      'step.started',
      'step.succeeded',
      'step.started',
      'run.waiting_approval',
    ]);
  });

  it('moves one state per tick: queued, running, then each step starts and succeeds', () => {
    let run = startRun();
    expect(run.status).toBe('QUEUED');
    run = tickRun(run);
    expect(run.status).toBe('RUNNING');
    run = tickRun(run);
    expect(run.steps.start).toBe('RUNNING');
    run = tickRun(run);
    expect(run.steps.start).toBe('SUCCEEDED');
    expect(run.cursor).toBe('summarize');
  });

  it('queues the run again on approval and finishes it, like routes/approvals.ts', () => {
    const approved = approveRun(pausedRun());
    expect(approved.status).toBe('QUEUED');
    expect(isActive(approved)).toBe(true);
    const done = settleRun(approved);
    expect(done.status).toBe('SUCCEEDED');
    expect(Object.values(done.steps).every((status) => status === 'SUCCEEDED')).toBe(true);
    expect(done.events.slice(9)).toEqual([
      'approval.decided',
      'step.succeeded',
      'step.started',
      'step.succeeded',
      'step.started',
      'step.succeeded',
      'run.succeeded',
    ]);
  });

  it('fails the run on rejection and never starts the next steps', () => {
    const run = rejectRun(pausedRun());
    expect(run.status).toBe('FAILED');
    expect(run.steps.approve).toBe('FAILED');
    expect(run.steps.post).toBe('PENDING');
    expect(run.events.slice(-3)).toEqual(['approval.decided', 'step.failed', 'run.failed']);
    expect(tickRun(run)).toBe(run);
  });

  it('skips the branch not taken when the issue is not a bug', () => {
    const run = settleRun(startRun(false));
    expect(run.status).toBe('SUCCEEDED');
    expect(run.steps.approve).toBe('SKIPPED');
    expect(run.steps.post).toBe('SKIPPED');
    expect(run.steps.result).toBe('SUCCEEDED');
    expect(run.events.filter((type) => type === 'step.skipped')).toHaveLength(2);
    expect(run.events).not.toContain('run.waiting_approval');
  });

  it('ignores decisions when nothing is waiting', () => {
    const run = startRun();
    expect(approveRun(run)).toBe(run);
    expect(rejectRun(run)).toBe(run);
  });

  it('only uses event types the engine emits', () => {
    const known = new Set([
      'run.started',
      'step.started',
      'step.succeeded',
      'step.failed',
      'step.skipped',
      'run.succeeded',
      'run.failed',
      'run.waiting_approval',
      'approval.decided',
    ]);
    const all = [...approvedRunEvents(), ...rejectRun(pausedRun()).events, ...settleRun(startRun(false)).events];
    expect(all.filter((type) => !known.has(type))).toEqual([]);
  });
});

describe('event stream', () => {
  const total = approvedRunEvents().length;

  it('delivers every event while connected', () => {
    let stream = streamAt(0);
    for (let index = 0; index < total + 3; index += 1) stream = tickStream(stream, total);
    expect(stream).toMatchObject({ produced: total, delivered: total, connected: true });
  });

  it('keeps producing while disconnected and replays the gap from Last-Event-ID', () => {
    let stream = tickStream(tickStream(streamAt(0), total), total);
    stream = disconnect(stream);
    stream = tickStream(tickStream(tickStream(stream, total), total), total);
    expect(stream).toMatchObject({ produced: 5, delivered: 2, connected: false });
    stream = reconnect(stream);
    expect(stream).toMatchObject({ produced: 5, delivered: 5, connected: true, lastEventId: 2, replayed: [3, 4, 5] });
    expect(reconnect(stream)).toBe(stream);
  });
});

describe('example canvas', () => {
  const ids = (steps: Step[]) => steps.map((step) => step.id);

  it('starts with the unreachable agent of the static drawing', () => {
    expect(validateSteps(starterCanvas().steps)).toEqual([{ code: 'UNREACHABLE_NODE', id: 'agent-1' }]);
  });

  it('becomes valid once an arrow leads to the agent', () => {
    const canvas = connect(starterCanvas(), 'trigger-1', 'agent-1');
    expect(validateSteps(canvas.steps)).toEqual([]);
  });

  it('follows the editor rules for arrows', () => {
    const canvas = starterCanvas();
    expect(connect(canvas, 'output-1', 'agent-1')).toBe(canvas);
    expect(connect(canvas, 'agent-1', 'trigger-1')).toBe(canvas);
    expect(connect(canvas, 'agent-1', 'agent-1')).toBe(canvas);
    expect(connect(canvas, 'trigger-1', 'output-1')).toBe(canvas);
  });

  it('labels condition arrows Yes then No', () => {
    let canvas = addStep(starterCanvas(), 'condition');
    canvas = connect(canvas, 'condition-4', 'agent-1');
    canvas = connect(canvas, 'condition-4', 'output-1');
    expect(canvas.steps.find((step) => step.id === 'condition-4')?.next).toEqual([
      { to: 'agent-1', branch: 'true' },
      { to: 'output-1', branch: 'false' },
    ]);
  });

  it('reports the same codes as workflow/validate.ts', () => {
    const steps: Step[] = [
      { id: 'a', type: 'agent', name: '', config: {}, next: [{ to: 'b' }] },
      { id: 'b', type: 'http', name: '', config: {}, next: [{ to: 'a' }] },
    ];
    expect(validateSteps(steps)).toEqual([
      { code: 'MISSING_TRIGGER', id: 'graph' },
      { code: 'MISSING_OUTPUT', id: 'graph' },
      { code: 'CYCLE', id: 'a' },
    ]);
    const twoStarts: Step[] = [
      { id: 't1', type: 'trigger', name: '', config: {}, next: [{ to: 'o' }] },
      { id: 't2', type: 'trigger', name: '', config: {}, next: [{ to: 'o' }] },
      { id: 'o', type: 'output', name: '', config: {}, next: [] },
    ];
    expect(validateSteps(twoStarts)).toEqual([
      { code: 'MULTIPLE_TRIGGERS', id: 't2' },
      { code: 'UNREACHABLE_NODE', id: 't2' },
    ]);
  });

  it('adds steps in free places up to the limit', () => {
    let canvas = starterCanvas();
    canvas = addStep(canvas, 'http');
    const point = canvas.points['http-4']!;
    expect(point).toEqual({ x: 112, y: 24 });
    for (let index = 0; index < 5; index += 1) canvas = addStep(canvas, 'agent');
    expect(canvas.steps).toHaveLength(MAX_STEPS);
    expect(addStep(canvas, 'agent')).toBe(canvas);
  });

  it('D1: addStep ignores a type that is not in the palette', () => {
    const canvas = starterCanvas();
    for (const type of ['<b>x</b>', '__proto__', 'loop'] as never[]) expect(addStep(canvas, type)).toBe(canvas);
  });

  it('removes a step with the arrows that touch it', () => {
    const canvas = removeStep(connect(starterCanvas(), 'trigger-1', 'agent-1'), 'agent-1');
    expect(ids(canvas.steps)).toEqual(['trigger-1', 'output-1']);
    expect(canvas.steps[0]!.next).toEqual([{ to: 'output-1' }]);
    expect(canvas.points['agent-1']).toBeUndefined();
  });

  it('removes a single arrow', () => {
    const canvas = disconnectEdge(starterCanvas(), 'trigger-1', 'output-1');
    expect(canvas.steps[0]!.next).toEqual([]);
    expect(validateSteps(canvas.steps).map((problem) => problem.code)).toEqual(['UNREACHABLE_NODE', 'UNREACHABLE_NODE']);
  });

  it('keeps moved steps inside the canvas', () => {
    expect(clampPoint({ x: -20, y: 999 })).toEqual({ x: 0, y: CANVAS.height - NODE.height });
    const canvas = moveStep(starterCanvas(), 'agent-1', { x: 40.4, y: 60.6 });
    expect(canvas.points['agent-1']).toEqual({ x: 40, y: 61 });
    const same = starterCanvas();
    expect(moveStep(same, 'missing', { x: 0, y: 0 })).toBe(same);
  });

  it('draws arrows from box edge to box edge', () => {
    expect(edgeLine({ x: 0, y: 0 }, { x: 200, y: 0 })).toEqual({ start: { x: 96, y: 22 }, end: { x: 200, y: 22 } });
    expect(edgeLine({ x: 0, y: 0 }, { x: 0, y: 100 })).toEqual({ start: { x: 48, y: 44 }, end: { x: 48, y: 100 } });
  });
});

describe('versions', () => {
  it('publishes the next number and keeps runs on the version they started with', () => {
    let state = startVersionRun(startVersions());
    expect(state.runs).toEqual([{ id: 1, version: 3 }]);
    state = publish(editDraft(state));
    expect(state).toMatchObject({ latest: 4, edited: false });
    state = startVersionRun(state);
    expect(state.runs).toEqual([
      { id: 2, version: 4 },
      { id: 1, version: 3 },
    ]);
  });

  it('shows the last three runs only', () => {
    let state = startVersions();
    for (let index = 0; index < 5; index += 1) state = startVersionRun(state);
    expect(state.runs.map((run) => run.id)).toEqual([5, 4, 3]);
  });
});

describe('resume after a restart', () => {
  const finish = (state: ResumeDemo) => {
    let current = state;
    for (let guard = 0; current.worker !== 'idle' && guard < 50; guard += 1) current = tickResume(current);
    return current;
  };

  it('runs every step once without a restart', () => {
    const done = finish(startResume());
    expect(done).toMatchObject({ saved: RESUME_STEPS, worker: 'idle', cut: null });
    expect(done.starts).toEqual([1, 1, 1, 1]);
  });

  it('repeats only the step in progress', () => {
    let state = startResume();
    // Step 1 and 2 finish, step 3 starts.
    for (let index = 0; index < 5; index += 1) state = tickResume(state);
    expect(state).toMatchObject({ saved: 2, active: true });
    state = restartWorker(state);
    expect(state).toMatchObject({ saved: 2, active: false, worker: 'down', cut: 2 });
    expect(restartWorker(state)).toBe(state);
    const done = finish(state);
    expect(done.saved).toBe(RESUME_STEPS);
    expect(done.starts).toEqual([1, 1, 2, 1]);
  });
});

describe('decision', () => {
  it('approves into QUEUED, rejects into FAILED, and stays decided', () => {
    const at = new Date('2026-12-24T10:00:00Z');
    expect(decide(waitingDecision(), true, at)).toEqual({ status: 'QUEUED', decidedAt: at });
    const rejected = decide(waitingDecision(), false, at);
    expect(rejected.status).toBe('FAILED');
    expect(decide(rejected, true, new Date())).toBe(rejected);
  });
});

describe('budget', () => {
  it('makes calls that fit and refuses the first that does not', () => {
    let state = startBudget(50);
    state = callModel(state, 12);
    expect(state).toMatchObject({ spent: 42, calls: 4, blocked: false });
    state = callModel(state, 12);
    expect(state).toMatchObject({ spent: 42, calls: 4, blocked: true });
    expect(callModel(state, 4)).toBe(state);
  });

  it('allows a call that lands exactly on the budget', () => {
    expect(callModel(startBudget(34), 4)).toMatchObject({ spent: 34, blocked: false });
  });

  it('formats cents as dollars', () => {
    expect(usd(4)).toBe('$0.04');
    expect(usd(100)).toBe('$1.00');
  });
});

describe('landing islands', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    jest.useFakeTimers();
    document.body.innerHTML = '';
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    act(() => render(null, container));
    jest.useRealTimers();
  });

  const button = (name: string) =>
    [...container.querySelectorAll('button')].find((item) => item.textContent?.trim() === name || item.getAttribute('aria-label') === name)!;

  it('hero: approves the paused run and finishes it', () => {
    act(() => render(<LandingRun lang="en" />, container));
    expect(container.querySelector('[role="status"]')?.textContent).toBe('Waiting for approval');
    expect(container.textContent).toContain('Example');

    act(() => button('Approve').click());
    expect(container.querySelector('[role="status"]')?.textContent).toBe('Queued');
    for (let index = 0; index < 10; index += 1) act(() => jest.advanceTimersByTime(650));
    expect(container.querySelector('[role="status"]')?.textContent).toBe('Succeeded');
    expect(container.querySelector('[data-step="post"]')?.getAttribute('data-status')).toBe('SUCCEEDED');
  });

  it('hero: runs the not-a-bug branch in Spanish', () => {
    act(() => render(<LandingRun lang="es" />, container));
    act(() => button('Rechazar').click());
    expect(container.querySelector('[role="status"]')?.textContent).toBe('Falló');

    const no = [...container.querySelectorAll<HTMLInputElement>('input[type="radio"]')][1]!;
    act(() => no.click());
    act(() => button('Ejecutar el ejemplo').click());
    for (let index = 0; index < 20; index += 1) act(() => jest.advanceTimersByTime(650));
    expect(container.querySelector('[data-step="approve"]')?.getAttribute('data-status')).toBe('SKIPPED');
  });

  it('canvas: adds a step from the palette event, connects it with the keyboard and validates', () => {
    act(() => render(<LandingCanvas lang="en" />, container));
    act(() => button('Validate').click());
    expect(container.textContent).toContain('UNREACHABLE_NODE');

    const node = (id: string) => container.querySelector<SVGGElement>(`[data-step="${id}"]`)!;
    const key = (target: Element, name: string) =>
      act(() => {
        target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
      });
    key(node('trigger-1'), 'Enter');
    expect(container.textContent).toContain('Now choose the step it leads to.');
    key(node('agent-1'), 'Enter');
    expect(container.textContent).not.toContain('UNREACHABLE_NODE');
    act(() => button('Validate').click());
    expect(container.textContent).toContain('Valid graph');

    act(() => {
      window.dispatchEvent(new CustomEvent(ADD_STEP_EVENT, { detail: 'http' }));
    });
    expect(node('http-4')).not.toBeNull();
    act(() => {
      node('http-4').dispatchEvent(new FocusEvent('focus'));
    });
    key(node('http-4'), 'ArrowRight');
    expect(node('http-4').getAttribute('transform')).toBe('translate(122 24)');
    key(node('http-4'), 'Delete');
    expect(node('http-4')).toBeNull();
  });

  // D1 (Security review 2): the event detail is untrusted; only PALETTE types add a step.
  it('canvas: ignores add-step events whose detail is not a palette type', () => {
    act(() => render(<LandingCanvas lang="en" />, container));
    const count = () => container.querySelectorAll('[data-step]').length;
    const before = count();
    for (const detail of ['<img src=x onerror=alert(1)>', '__proto__', 'constructor', 'loop', 42, null, { type: 'agent' }]) {
      act(() => {
        window.dispatchEvent(new CustomEvent(ADD_STEP_EVENT, { detail }));
      });
    }
    expect(count()).toBe(before);
    expect(container.innerHTML).not.toContain('onerror');
    expect(container.textContent).not.toContain('undefined');
    // A palette type still works.
    act(() => {
      window.dispatchEvent(new CustomEvent(ADD_STEP_EVENT, { detail: 'agent' }));
    });
    expect(count()).toBe(before + 1);
  });

  it('stream: replays missed events after a reconnect', () => {
    act(() => render(<LandingStream lang="en" />, container));
    act(() => button('Replay the run').click());
    act(() => jest.advanceTimersByTime(900 * 2));
    act(() => button('Disconnect').click());
    act(() => jest.advanceTimersByTime(900 * 3));
    expect(container.textContent).toContain('3 events waiting on the server');
    act(() => button('Reconnect').click());
    expect(container.textContent).toContain('Reconnected with Last-Event-ID: 2. Replayed 3 missed events.');
    expect(container.querySelectorAll('li.replay')).toHaveLength(3);
  });
});
