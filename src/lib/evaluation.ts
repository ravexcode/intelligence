/**
 * Agent evaluations run in the background: `POST /agents/:id/evaluations`
 * answers 202 and the result is read later. This waits for it with a growing
 * delay, so a long comparison does not keep an HTTP request open.
 */
import { api, type AgentCompareResponse, type AgentEvaluation, type AgentTestResponse, type EvaluationInput } from './api';

export type EvaluationOptions = {
  /** Called on every read, so the page can show "Queued" or "Running". */
  onUpdate?: (evaluation: AgentEvaluation) => void;
  /** Stops waiting; the evaluation keeps running on the server. */
  signal?: AbortSignal;
  /** Gives up after this long (the evaluation stays in the list). */
  timeoutMs?: number;
  /** Waits between reads; tests pass a fake. */
  sleep?: (ms: number) => Promise<void>;
  read?: (agentId: string, evaluationId: string) => Promise<AgentEvaluation>;
};

export class EvaluationFailed extends Error {
  constructor(readonly evaluation: AgentEvaluation) {
    super(evaluation.error ?? 'Evaluation failed');
  }
}

export class EvaluationTimeout extends Error {
  constructor(readonly evaluation: AgentEvaluation) {
    super('Evaluation still running');
  }
}

const FIRST_DELAY_MS = 1_000;
const MAX_DELAY_MS = 5_000;
const DEFAULT_TIMEOUT_MS = 10 * 60_000;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const isFinished = (evaluation: Pick<AgentEvaluation, 'status'>) =>
  evaluation.status === 'SUCCEEDED' || evaluation.status === 'FAILED';

/** Reads `evaluation` until it finishes. Resolves with the one that succeeded; rejects on failure or timeout. */
export async function waitForEvaluation(agentId: string, evaluation: AgentEvaluation, options: EvaluationOptions = {}): Promise<AgentEvaluation> {
  const sleep = options.sleep ?? wait;
  const read = options.read ?? api.evaluation;
  const deadline = Date.now() + (options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  let current = evaluation;
  let delay = FIRST_DELAY_MS;
  options.onUpdate?.(current);
  while (!isFinished(current) || (current.status === 'SUCCEEDED' && current.result === undefined)) {
    if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (Date.now() >= deadline) throw new EvaluationTimeout(current);
    await sleep(delay);
    delay = Math.min(Math.round(delay * 1.5), MAX_DELAY_MS);
    current = await read(agentId, current.id);
    options.onUpdate?.(current);
  }
  if (current.status === 'FAILED') throw new EvaluationFailed(current);
  return current;
}

/** Starts an evaluation and waits for its result. */
export async function runEvaluation(agentId: string, input: EvaluationInput, options: EvaluationOptions = {}) {
  const started = await api.startEvaluation(agentId, input);
  return waitForEvaluation(agentId, started, options);
}

export function testResult(evaluation: AgentEvaluation): Required<AgentTestResponse> | null {
  const result = evaluation.result as Partial<Required<AgentTestResponse>> | null | undefined;
  return result && Array.isArray(result.data) && result.summary ? (result as Required<AgentTestResponse>) : null;
}

export function compareResult(evaluation: AgentEvaluation): AgentCompareResponse | null {
  const result = evaluation.result as Partial<AgentCompareResponse> | null | undefined;
  return result && result.a && result.b ? (result as AgentCompareResponse) : null;
}
