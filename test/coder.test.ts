import { describe, expect, it } from '@jest/globals';
import { splitGitDiff } from '../src/lib/diff';
import { api, ERROR_TEXT, errorMessage, type CoderStatus, type SandboxAllowance } from '../src/lib/api';
import {
  CODER_EVENT_TEXT,
  CODER_STATUS,
  isCoderActive,
  minutes,
  safeUpgradeUrl,
  sandboxLock,
  sandboxShare,
  taskErrorText,
} from '../src/components/islands/app/coder';

const DIFF = [
  'diff --git a/src/index.js b/src/index.js',
  'index 1111111..2222222 100644',
  '--- a/src/index.js',
  '+++ b/src/index.js',
  '@@ -1 +1 @@',
  '-export const sum = (a, b) => a - b;',
  '+export const sum = (a, b) => a + b;',
  'diff --git a/docs/new.md b/docs/new.md',
  'new file mode 100644',
  'index 0000000..3333333',
  '--- /dev/null',
  '+++ b/docs/new.md',
  '@@ -0,0 +1 @@',
  '+# new',
  'diff --git a/old.txt b/old.txt',
  'deleted file mode 100644',
  '--- a/old.txt',
  '+++ /dev/null',
  '@@ -1 +0,0 @@',
  '--- not a header inside a hunk',
  '',
].join('\n');

describe('Coder (FE6)', () => {
  it('splits a multi-file git diff per file with its status', () => {
    const files = splitGitDiff(DIFF);
    expect(files.map((file) => [file.path, file.status])).toEqual([
      ['src/index.js', 'modified'],
      ['docs/new.md', 'added'],
      ['old.txt', 'deleted'],
    ]);
    expect(files[0]?.lines.filter((line) => line.kind !== 'same').map((line) => line.kind)).toEqual(['removed', 'added']);
    expect(files[1]?.lines).toContainEqual({ kind: 'added', text: '# new' });
    // "--- x" inside a hunk is a removed line, not a header.
    expect(files[2]?.lines).toContainEqual({ kind: 'removed', text: '-- not a header inside a hunk' });
    expect(splitGitDiff('')).toEqual([]);
  });

  it('knows which statuses are still running and labels every status and known event', () => {
    expect(isCoderActive('QUEUED')).toBe(true);
    expect(isCoderActive('RUNNING')).toBe(true);
    expect(isCoderActive('COMPLETED')).toBe(false);
    expect(isCoderActive('CANCELLED')).toBe(false);
    expect(Object.keys(CODER_STATUS).sort()).toEqual(['CANCELLED', 'COMPLETED', 'FAILED', 'QUEUED', 'RUNNING']);
    for (const type of ['sandbox.created', 'sandbox.destroyed', 'tests.finished', 'github.written', 'task.failed']) {
      expect(CODER_EVENT_TEXT[type]).toBeTruthy();
    }
  });

  it('talks to the backend Coder routes and explains its errors', () => {
    expect(api.coderStreamPath('t1')).toBe('/coder-tasks/t1/stream');
    for (const code of ['CODER_NOT_CONFIGURED', 'CODER_TASK_ACTIVE', 'CODER_TASK_BUSY', 'CODER_TASK_NOT_CANCELLABLE', 'CODER_TASK_NOT_FOUND']) {
      expect(ERROR_TEXT[code]).toBeTruthy();
    }
  });
});

const allowance = (overrides: Partial<SandboxAllowance> = {}): SandboxAllowance => ({
  enabled: true,
  monthlySeconds: 18_000,
  usedSeconds: 3_600,
  reservedSeconds: 0,
  remainingSeconds: 14_400,
  maxConcurrent: 1,
  activeTasks: 0,
  activeCpuMs: 0,
  memoryMbSeconds: 0,
  periodStart: '2026-12-01T00:00:00.000Z',
  periodEnd: '2027-01-01T00:00:00.000Z',
  ...overrides,
});
const status = (sandbox?: SandboxAllowance, configured = true): CoderStatus => ({
  configured,
  provider: configured ? 'vercel' : null,
  networkIsolation: configured ? true : null,
  ...(sandbox ? { sandbox } : {}),
  upgradeUrl: null,
});

describe('Coder: paid cloud sandbox', () => {
  it('locks from the server state: unconfigured, not entitled, out of minutes', () => {
    expect(sandboxLock(undefined)).toBeNull();
    expect(sandboxLock(status(allowance(), false))).toBe('unconfigured');
    expect(sandboxLock(status(allowance({ enabled: false, monthlySeconds: 0 })))).toBe('locked');
    expect(sandboxLock(status(allowance({ remainingSeconds: 119 })))).toBe('quota');
    expect(sandboxLock(status(allowance()))).toBeNull();
    // Older server without the gate: the UI doesn't invent a lock.
    expect(sandboxLock(status(undefined))).toBeNull();
  });

  it('meters minutes with reservations and never under-reports', () => {
    expect(sandboxShare(allowance())).toBe(20);
    expect(sandboxShare(allowance({ reservedSeconds: 3_600 }))).toBe(40);
    expect(sandboxShare(allowance({ usedSeconds: 99_999 }))).toBe(100);
    expect(sandboxShare(allowance({ monthlySeconds: 0 }))).toBe(100);
    expect(minutes(61)).toBe(2);
    expect(minutes(0)).toBe(0);
  });

  it('only follows an https upgrade link (payment seam) and maps paid-feature errors', () => {
    expect(safeUpgradeUrl('https://billing.example.com/upgrade')).toBe('https://billing.example.com/upgrade');
    expect(safeUpgradeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUpgradeUrl('http://insecure.example.com')).toBeNull();
    expect(safeUpgradeUrl(null)).toBeNull();
    for (const code of ['SANDBOX_ENTITLEMENT_REQUIRED', 'SANDBOX_QUOTA_EXCEEDED', 'SANDBOX_CONCURRENCY_LIMIT']) {
      expect(ERROR_TEXT[code]).toBeTruthy();
      expect(errorMessage({ status: 402, code, message: 'x' })).toBe(ERROR_TEXT[code]);
    }
    expect(taskErrorText('SANDBOX_QUOTA_EXCEEDED: El workspace agotó su cuota')).toBe(ERROR_TEXT.SANDBOX_QUOTA_EXCEEDED);
    expect(taskErrorText('CODER_TIMEOUT: El turno superó el tiempo máximo')).toBe('CODER_TIMEOUT: El turno superó el tiempo máximo');
    for (const type of ['sandbox.reserved', 'sandbox.network', 'sandbox.usage']) expect(CODER_EVENT_TEXT[type]).toBeTruthy();
  });
});
