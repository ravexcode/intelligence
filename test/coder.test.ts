import { describe, expect, it } from '@jest/globals';
import { splitGitDiff } from '../src/lib/diff';
import { api, ERROR_TEXT } from '../src/lib/api';
import { CODER_EVENT_TEXT, CODER_STATUS, isCoderActive } from '../src/components/islands/app/coder';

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
