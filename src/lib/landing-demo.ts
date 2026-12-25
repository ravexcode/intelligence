/**
 * Logic of the interactive examples on the landing page. It runs in the browser
 * only: nothing here makes a request. Statuses, event names and validation codes
 * follow ../backend (engine/runner.ts, engine/events.ts, routes/approvals.ts,
 * workflow/validate.ts), so the examples only show what the product does.
 */
import type { NodeType, RunStatus } from './api';
import { connectSteps, type Connection, type Point, type Step } from './scene';

// ---------------------------------------------------------------------------
// Run: the hero window and the event stream
// ---------------------------------------------------------------------------

export type StepStatus = 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'SKIPPED';
export type DemoRunStatus = Exclude<RunStatus, 'CANCELLED'>;

export interface RunNode {
  id: string;
  type: NodeType;
  /** English source text; translate with `t`. */
  label: string;
  next: Connection[];
}

/** Issue triage: a bug needs an approved reply, anything else goes straight to the result. */
export const TRIAGE: RunNode[] = [
  { id: 'start', type: 'trigger', label: 'Start manually', next: [{ to: 'summarize' }] },
  { id: 'summarize', type: 'agent', label: 'Summarize the issue', next: [{ to: 'is-bug' }] },
  {
    id: 'is-bug',
    type: 'condition',
    label: 'Is it a bug?',
    next: [
      { to: 'approve', branch: 'true' },
      { to: 'result', branch: 'false' },
    ],
  },
  { id: 'approve', type: 'human_approval', label: 'Approve the reply', next: [{ to: 'post' }] },
  { id: 'post', type: 'http', label: 'Post the reply', next: [{ to: 'result' }] },
  { id: 'result', type: 'output', label: 'Result', next: [] },
];

/** English source text; translate with `t`. */
export const STEP_TEXT: Record<StepStatus, string> = {
  PENDING: 'Pending',
  RUNNING: 'Running',
  SUCCEEDED: 'Succeeded',
  FAILED: 'Failed',
  SKIPPED: 'Skipped',
};

/** English source text; translate with `t`. */
export const RUN_TEXT: Record<DemoRunStatus, string> = {
  QUEUED: 'Queued',
  RUNNING: 'Running',
  WAITING_APPROVAL: 'Waiting for approval',
  SUCCEEDED: 'Succeeded',
  FAILED: 'Failed',
};

export interface RunDemo {
  status: DemoRunStatus;
  steps: Record<string, StepStatus>;
  /** Step the worker handles next; null once the run ends. */
  cursor: string | null;
  isBug: boolean;
  decision: 'APPROVED' | 'REJECTED' | null;
  /** Event types in order; the sequence number is the index plus one. */
  events: string[];
}

const nodeOf = (id: string) => TRIAGE.find((node) => node.id === id)!;

function nextOf(id: string, isBug: boolean): string | null {
  const node = nodeOf(id);
  if (node.type === 'condition') return node.next.find((item) => item.branch === String(isBug))?.to ?? null;
  return node.next[0]?.to ?? null;
}

/** A new run is queued with every step pending. */
export function startRun(isBug = true): RunDemo {
  return {
    status: 'QUEUED',
    steps: Object.fromEntries(TRIAGE.map((node) => [node.id, 'PENDING' as StepStatus])),
    cursor: TRIAGE[0]!.id,
    isBug,
    decision: null,
    events: [],
  };
}

export const isActive = (run: RunDemo) => run.status === 'QUEUED' || run.status === 'RUNNING';

/** One move of the worker. Runs that wait or ended stay as they are. */
export function tickRun(run: RunDemo): RunDemo {
  const { cursor } = run;
  if (run.status === 'QUEUED') {
    // An approval queues the run again; the worker records the decision and moves on.
    if (run.decision === 'APPROVED' && cursor) {
      return {
        ...run,
        status: 'RUNNING',
        steps: { ...run.steps, [cursor]: 'SUCCEEDED' },
        cursor: nextOf(cursor, run.isBug),
        events: [...run.events, 'approval.decided', 'step.succeeded'],
      };
    }
    return { ...run, status: 'RUNNING', events: [...run.events, 'run.started'] };
  }
  if (run.status !== 'RUNNING' || !cursor) return run;

  if (run.steps[cursor] === 'PENDING') {
    const waits = nodeOf(cursor).type === 'human_approval';
    return {
      ...run,
      status: waits ? 'WAITING_APPROVAL' : 'RUNNING',
      steps: { ...run.steps, [cursor]: 'RUNNING' },
      events: [...run.events, 'step.started', ...(waits ? ['run.waiting_approval'] : [])],
    };
  }

  const next = nextOf(cursor, run.isBug);
  const steps: Record<string, StepStatus> = { ...run.steps, [cursor]: 'SUCCEEDED' };
  const events = [...run.events, 'step.succeeded'];
  if (next) return { ...run, steps, cursor: next, events };
  // The branch not taken is skipped when the run succeeds.
  for (const node of TRIAGE) {
    if (steps[node.id] !== 'PENDING') continue;
    steps[node.id] = 'SKIPPED';
    events.push('step.skipped');
  }
  return { ...run, status: 'SUCCEEDED', steps, cursor: null, events: [...events, 'run.succeeded'] };
}

/** Ticks until the run waits for someone or ends. */
export function settleRun(run: RunDemo): RunDemo {
  let current = run;
  for (let guard = 0; isActive(current) && guard < 100; guard += 1) current = tickRun(current);
  return current;
}

export function approveRun(run: RunDemo): RunDemo {
  if (run.status !== 'WAITING_APPROVAL') return run;
  return { ...run, status: 'QUEUED', decision: 'APPROVED' };
}

/** A rejection fails the run at once; the steps after it never start. */
export function rejectRun(run: RunDemo): RunDemo {
  if (run.status !== 'WAITING_APPROVAL' || !run.cursor) return run;
  return {
    ...run,
    status: 'FAILED',
    decision: 'REJECTED',
    steps: { ...run.steps, [run.cursor]: 'FAILED' },
    cursor: null,
    events: [...run.events, 'approval.decided', 'step.failed', 'run.failed'],
  };
}

/** What the page shows before any script runs: the run paused at the approval. */
export const pausedRun = (): RunDemo => settleRun(startRun(true));

/** Every event of an approved run, in order. */
export const approvedRunEvents = (): string[] => settleRun(approveRun(pausedRun())).events;

// ---------------------------------------------------------------------------
// Event stream: replay from Last-Event-ID
// ---------------------------------------------------------------------------

export interface StreamDemo {
  /** Events the run has written so far. */
  produced: number;
  /** Events the browser has received. */
  delivered: number;
  connected: boolean;
  /** Last-Event-ID sent on the latest reconnect. */
  lastEventId: number | null;
  /** Sequence numbers that arrived as a replay. */
  replayed: number[];
}

export const streamAt = (produced: number): StreamDemo => ({
  produced,
  delivered: produced,
  connected: true,
  lastEventId: null,
  replayed: [],
});

/** The run writes one more event; a connected browser receives it at once. */
export function tickStream(stream: StreamDemo, total: number): StreamDemo {
  if (stream.produced >= total) return stream;
  const produced = stream.produced + 1;
  return { ...stream, produced, delivered: stream.connected ? produced : stream.delivered };
}

export const disconnect = (stream: StreamDemo): StreamDemo => ({ ...stream, connected: false });

/** The browser sends the last sequence it saw and the server replays the rest. */
export function reconnect(stream: StreamDemo): StreamDemo {
  if (stream.connected) return stream;
  const missed = Array.from({ length: stream.produced - stream.delivered }, (_, index) => stream.delivered + index + 1);
  return {
    ...stream,
    connected: true,
    delivered: stream.produced,
    lastEventId: stream.delivered,
    replayed: [...stream.replayed, ...missed],
  };
}

// ---------------------------------------------------------------------------
// Canvas: place, connect and validate steps
// ---------------------------------------------------------------------------

export const CANVAS = { width: 320, height: 210 } as const;
export const NODE = { width: 96, height: 44 } as const;
export const MAX_STEPS = 6;
/** The node types the landing page lists. */
export const PALETTE: NodeType[] = ['trigger', 'agent', 'condition', 'http', 'human_approval', 'output'];
/** The palette island asks the canvas island to add a step through this window event. */
export const ADD_STEP_EVENT = 'ld:add-step';

/**
 * D1: any script on the page can dispatch ADD_STEP_EVENT, so its `detail` is
 * untrusted. Returns the palette type it names, or null for anything else.
 */
export function paletteType(detail: unknown): NodeType | null {
  return typeof detail === 'string' && (PALETTE as string[]).includes(detail) ? (detail as NodeType) : null;
}

export type ProblemCode = 'MISSING_TRIGGER' | 'MULTIPLE_TRIGGERS' | 'MISSING_OUTPUT' | 'UNREACHABLE_NODE' | 'CYCLE';
/** `id` is the step that caused it, or `graph`. */
export type Problem = { code: ProblemCode; id: string };

export interface CanvasDemo {
  steps: Step[];
  points: Record<string, Point>;
  /** Counter for new step ids, so ids stay readable and stable. */
  added: number;
}

const step = (id: string, type: NodeType, next: Connection[] = []): Step => ({ id, type, name: '', config: {}, next });

/** The drawing from the static page: the agent has no arrow leading to it. */
export function starterCanvas(): CanvasDemo {
  return {
    steps: [step('trigger-1', 'trigger', [{ to: 'output-1' }]), step('output-1', 'output'), step('agent-1', 'agent')],
    points: { 'trigger-1': { x: 16, y: 24 }, 'output-1': { x: 208, y: 24 }, 'agent-1': { x: 208, y: 130 } },
    added: 3,
  };
}

export function clampPoint({ x, y }: Point): Point {
  return {
    x: Math.round(Math.min(CANVAS.width - NODE.width, Math.max(0, x))),
    y: Math.round(Math.min(CANVAS.height - NODE.height, Math.max(0, y))),
  };
}

export function moveStep(canvas: CanvasDemo, id: string, point: Point): CanvasDemo {
  if (!canvas.points[id]) return canvas;
  return { ...canvas, points: { ...canvas.points, [id]: clampPoint(point) } };
}

/** Free places in reading order; a new step takes the first one nobody covers. */
const SLOTS: Point[] = [0, 1].flatMap((row) => [0, 1, 2].map((col) => ({ x: 16 + col * 96, y: 24 + row * 106 })));

export function addStep(canvas: CanvasDemo, type: NodeType): CanvasDemo {
  if (canvas.steps.length >= MAX_STEPS || !paletteType(type)) return canvas;
  const taken = Object.values(canvas.points);
  const overlaps = (a: Point, b: Point) => Math.abs(a.x - b.x) < NODE.width && Math.abs(a.y - b.y) < NODE.height;
  const place = SLOTS.find((slot) => !taken.some((point) => overlaps(slot, point))) ?? { x: 112, y: 83 };
  const added = canvas.added + 1;
  const id = `${type}-${added}`;
  return { steps: [...canvas.steps, step(id, type)], points: { ...canvas.points, [id]: place }, added };
}

export function removeStep(canvas: CanvasDemo, id: string): CanvasDemo {
  const points = { ...canvas.points };
  delete points[id];
  const steps = canvas.steps
    .filter((item) => item.id !== id)
    .map((item) => ({ ...item, next: item.next.filter((link) => link.to !== id) }));
  return { ...canvas, steps, points };
}

/** Same rules as the editor: no arrow out of an output or into the start, conditions take Yes then No. */
export function connect(canvas: CanvasDemo, from: string, to: string): CanvasDemo {
  const steps = connectSteps(canvas.steps, from, to);
  return steps === canvas.steps ? canvas : { ...canvas, steps };
}

export function disconnectEdge(canvas: CanvasDemo, from: string, to: string, branch?: string): CanvasDemo {
  const steps = canvas.steps.map((item) =>
    item.id === from ? { ...item, next: item.next.filter((link) => link.to !== to || link.branch !== branch) } : item,
  );
  return { ...canvas, steps };
}

/** An arrow from the edge of one step box to the edge of another, along the line between their centres. */
export function edgeLine(from: Point, to: Point): { start: Point; end: Point } {
  const half = { x: NODE.width / 2, y: NODE.height / 2 };
  const a = { x: from.x + half.x, y: from.y + half.y };
  const b = { x: to.x + half.x, y: to.y + half.y };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return { start: a, end: b };
  // Fraction of the centre line that falls inside one box.
  const inside = Math.min(dx ? half.x / Math.abs(dx) : Infinity, dy ? half.y / Math.abs(dy) : Infinity);
  const round = (value: number) => Math.round(value * 10) / 10;
  return {
    start: { x: round(a.x + dx * inside), y: round(a.y + dy * inside) },
    end: { x: round(b.x - dx * inside), y: round(b.y - dy * inside) },
  };
}

/** WF-1, WF-3 and WF-4 of ../backend/src/workflow/validate.ts, in the same order. */
export function validateSteps(steps: Step[]): Problem[] {
  const problems: Problem[] = [];
  const ids = new Set(steps.map((item) => item.id));
  const triggers = steps.filter((item) => item.type === 'trigger');
  const first = triggers[0];
  if (!first) problems.push({ code: 'MISSING_TRIGGER', id: 'graph' });
  for (const extra of triggers.slice(1)) problems.push({ code: 'MULTIPLE_TRIGGERS', id: extra.id });
  if (!steps.some((item) => item.type === 'output')) problems.push({ code: 'MISSING_OUTPUT', id: first?.id ?? 'graph' });

  const adjacency = new Map(steps.map((item) => [item.id, item.next.map((link) => link.to).filter((to) => ids.has(to))]));

  if (first) {
    const reachable = new Set([first.id]);
    const queue = [first.id];
    for (let index = 0; index < queue.length; index += 1) {
      for (const next of adjacency.get(queue[index]!) ?? []) {
        if (reachable.has(next)) continue;
        reachable.add(next);
        queue.push(next);
      }
    }
    for (const item of steps) if (!reachable.has(item.id)) problems.push({ code: 'UNREACHABLE_NODE', id: item.id });
  }

  const state = new Map<string, 'open' | 'done'>();
  const reported = new Set<string>();
  const visit = (id: string, path: string[]) => {
    state.set(id, 'open');
    for (const next of adjacency.get(id) ?? []) {
      if (state.get(next) === 'open') {
        const key = [...new Set(path.slice(Math.max(0, path.indexOf(next))))].sort().join('|');
        if (!reported.has(key)) {
          reported.add(key);
          problems.push({ code: 'CYCLE', id: next });
        }
      } else if (!state.has(next)) visit(next, [...path, next]);
    }
    state.set(id, 'done');
  };
  for (const item of steps) if (!state.has(item.id)) visit(item.id, [item.id]);

  return problems;
}

// ---------------------------------------------------------------------------
// Versions: publishing freezes the draft, runs keep their version
// ---------------------------------------------------------------------------

export interface VersionsDemo {
  latest: number;
  /** The draft differs from the latest version. */
  edited: boolean;
  /** Newest first. */
  runs: { id: number; version: number }[];
}

export const startVersions = (): VersionsDemo => ({ latest: 3, edited: false, runs: [] });
export const editDraft = (versions: VersionsDemo): VersionsDemo => ({ ...versions, edited: true });
/** Publishing always freezes the draft as the next number; older versions and runs do not change. */
export const publish = (versions: VersionsDemo): VersionsDemo => ({ ...versions, latest: versions.latest + 1, edited: false });

/** A new run uses the latest version and keeps it. Only the last three stay on screen. */
export function startVersionRun(versions: VersionsDemo): VersionsDemo {
  const id = (versions.runs[0]?.id ?? 0) + 1;
  return { ...versions, runs: [{ id, version: versions.latest }, ...versions.runs].slice(0, 3) };
}

// ---------------------------------------------------------------------------
// Resume: finished steps are saved, a restart repeats only the step in progress
// ---------------------------------------------------------------------------

export const RESUME_STEPS = 4;

export interface ResumeDemo {
  /** Steps saved as finished. */
  saved: number;
  /** The step after the saved ones is running. */
  active: boolean;
  worker: 'idle' | 'up' | 'down';
  /** Saved steps when the worker restarted; null without a restart. */
  cut: number | null;
  /** How many times each step started. */
  starts: number[];
}

/** The static picture: two saved steps, a restart, the third step resumes. */
export const restartedResume = (): ResumeDemo => ({ saved: 2, active: false, worker: 'idle', cut: 2, starts: [1, 1, 1, 0] });

export const startResume = (): ResumeDemo => ({
  saved: 0,
  active: false,
  worker: 'up',
  cut: null,
  starts: Array.from({ length: RESUME_STEPS }, () => 0),
});

export function tickResume(resume: ResumeDemo): ResumeDemo {
  if (resume.worker === 'down') return { ...resume, worker: 'up' };
  if (resume.worker !== 'up') return resume;
  if (resume.active) {
    const saved = resume.saved + 1;
    return { ...resume, saved, active: false, worker: saved === RESUME_STEPS ? 'idle' : 'up' };
  }
  const starts = resume.starts.map((count, index) => (index === resume.saved ? count + 1 : count));
  return { ...resume, active: true, starts };
}

/** The step in progress is lost, the saved ones are not. */
export function restartWorker(resume: ResumeDemo): ResumeDemo {
  if (resume.worker !== 'up') return resume;
  return { ...resume, worker: 'down', active: false, cut: resume.saved };
}

// ---------------------------------------------------------------------------
// Decision: approve queues the run again, reject fails it
// ---------------------------------------------------------------------------

export interface DecisionDemo {
  status: 'WAITING_APPROVAL' | 'QUEUED' | 'FAILED';
  decidedAt: Date | null;
}

export const waitingDecision = (): DecisionDemo => ({ status: 'WAITING_APPROVAL', decidedAt: null });

/** A decision is final: a second one changes nothing (APPROVAL_ALREADY_DECIDED). */
export function decide(decision: DecisionDemo, approved: boolean, at: Date): DecisionDemo {
  if (decision.status !== 'WAITING_APPROVAL') return decision;
  return { status: approved ? 'QUEUED' : 'FAILED', decidedAt: at };
}

// ---------------------------------------------------------------------------
// Budget: the estimate is checked before each model call
// ---------------------------------------------------------------------------

/** Amounts in cents, so sums stay exact. */
export const BUDGETS = [25, 50, 100];
export const ESTIMATES = [
  { cents: 4, label: 'Short prompt' },
  { cents: 12, label: 'Long prompt' },
] as const;

export interface BudgetDemo {
  budget: number;
  spent: number;
  calls: number;
  /** The last call did not fit: it was not made and the run failed. */
  blocked: boolean;
}

export const startBudget = (budget = 50): BudgetDemo => ({ budget, spent: 30, calls: 3, blocked: false });

export function callModel(state: BudgetDemo, estimate: number): BudgetDemo {
  if (state.blocked) return state;
  if (state.spent + estimate > state.budget) return { ...state, blocked: true };
  return { ...state, spent: state.spent + estimate, calls: state.calls + 1 };
}

export const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;
