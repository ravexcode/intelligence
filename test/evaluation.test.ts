import { describe, expect, it, jest } from '@jest/globals';
import { compileProblems, type AgentEvaluation } from '../src/lib/api';
import { parseUnifiedDiff } from '../src/lib/diff';
import { EvaluationFailed, EvaluationTimeout, compareResult, testResult, waitForEvaluation } from '../src/lib/evaluation';
import { agentsMdConflict } from '../src/components/islands/app/agent-lab';

const evaluation = (status: AgentEvaluation['status'], extra: Partial<AgentEvaluation> = {}): AgentEvaluation => ({
  id: 'e1',
  agentId: 'a1',
  kind: 'TEST_CASES',
  status,
  error: null,
  attempts: 0,
  startedAt: null,
  finishedAt: null,
  createdAt: '2026-12-22T00:00:00.000Z',
  ...extra,
});
const summary = { total: 1, succeeded: 1, passed: 1, failed: 0, cost: 0.01, durationMs: 1200 };
const sleep = async () => {};

describe('waitForEvaluation', () => {
  it('reads until it finishes and reports each state', async () => {
    const done = evaluation('SUCCEEDED', { result: { version: 2, summary, data: [] } });
    const read = jest.fn<(agentId: string, id: string) => Promise<AgentEvaluation>>()
      .mockResolvedValueOnce(evaluation('RUNNING'))
      .mockResolvedValueOnce(done);
    const seen: string[] = [];
    const result = await waitForEvaluation('a1', evaluation('QUEUED'), { read, sleep, onUpdate: (item) => seen.push(item.status) });
    expect(result).toBe(done);
    expect(seen).toEqual(['QUEUED', 'RUNNING', 'SUCCEEDED']);
    expect(read).toHaveBeenCalledWith('a1', 'e1');
  });

  it('reads once more when a finished evaluation came without its result (list view)', async () => {
    const full = evaluation('SUCCEEDED', { result: { version: 1, summary, data: [] } });
    const read = jest.fn<(agentId: string, id: string) => Promise<AgentEvaluation>>().mockResolvedValue(full);
    expect(await waitForEvaluation('a1', evaluation('SUCCEEDED'), { read, sleep })).toBe(full);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('rejects with the server error when it fails', async () => {
    const read = jest.fn<(agentId: string, id: string) => Promise<AgentEvaluation>>().mockResolvedValue(evaluation('FAILED', { error: 'No provider' }));
    await expect(waitForEvaluation('a1', evaluation('QUEUED'), { read, sleep })).rejects.toBeInstanceOf(EvaluationFailed);
  });

  it('gives up after the timeout without failing the evaluation', async () => {
    const read = jest.fn<(agentId: string, id: string) => Promise<AgentEvaluation>>().mockResolvedValue(evaluation('RUNNING'));
    await expect(waitForEvaluation('a1', evaluation('QUEUED'), { read, sleep, timeoutMs: 0 })).rejects.toBeInstanceOf(EvaluationTimeout);
  });

  it('stops when aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const read = jest.fn<(agentId: string, id: string) => Promise<AgentEvaluation>>();
    await expect(waitForEvaluation('a1', evaluation('QUEUED'), { read, sleep, signal: controller.signal })).rejects.toThrow('Aborted');
    expect(read).not.toHaveBeenCalled();
  });
});

describe('evaluation results', () => {
  it('tells a test run from a comparison', () => {
    const single = evaluation('SUCCEEDED', { result: { version: 1, summary, data: [] } });
    const pair = evaluation('SUCCEEDED', { kind: 'COMPARE', result: { a: { version: 1, summary, data: [] }, b: { version: 2, summary, data: [] } } });
    expect(testResult(single)?.version).toBe(1);
    expect(compareResult(single)).toBeNull();
    expect(compareResult(pair)?.b.version).toBe(2);
    expect(testResult(pair)).toBeNull();
    expect(testResult(evaluation('RUNNING'))).toBeNull();
  });
});

describe('parseUnifiedDiff', () => {
  it('drops file headers and keeps hunks, additions and removals', () => {
    const diff = ['--- a/AGENTS.md', '+++ b/AGENTS.md', '@@ -1,2 +1,2 @@', ' # Agent', '-old', '+new', '--- rule'].join('\n');
    expect(parseUnifiedDiff(diff)).toEqual([
      { kind: 'same', text: '@@ -1,2 +1,2 @@' },
      { kind: 'same', text: '# Agent' },
      { kind: 'removed', text: 'old' },
      { kind: 'added', text: 'new' },
      { kind: 'removed', text: '-- rule' },
    ]);
  });
});

describe('error details', () => {
  it('reads compile problems only from WORKFLOW_INVALID', () => {
    const details = [{ sourceElementId: 's1', code: 'UNSUPPORTED_TRIGGER', message: 'x' }];
    expect(compileProblems({ status: 422, code: 'WORKFLOW_INVALID', details })).toEqual(details);
    expect(compileProblems({ status: 409, code: 'AGENTS_MD_CHANGED', details: { existingSha: 'a' } })).toBeNull();
    expect(compileProblems(new Error('x'))).toBeNull();
  });

  it('reads the AGENTS.md conflict the server sends with 409', () => {
    const details = { existingSha: 'a'.repeat(40), diff: '@@ -1 +1 @@' };
    expect(agentsMdConflict({ status: 409, code: 'AGENTS_MD_CONFIRMATION_REQUIRED', message: '', details })).toEqual(details);
    expect(agentsMdConflict({ status: 409, code: 'AGENTS_MD_CHANGED', message: '', details })).toEqual(details);
    expect(agentsMdConflict({ status: 409, code: 'CARD_CONFLICT', message: '', details })).toBeNull();
    expect(agentsMdConflict({ status: 409, code: 'AGENTS_MD_CHANGED', message: '' })).toBeNull();
  });
});
