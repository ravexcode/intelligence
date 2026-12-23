/** Line diff (longest common subsequence) for small texts like AGENTS.md or instructions. */

export type DiffLine = { kind: 'same' | 'added' | 'removed'; text: string };

/** Lines past this many on either side are compared as a whole block, to keep memory bounded. */
const MAX_LINES = 2000;

export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.replace(/\r\n?/g, '\n').split('\n');
  const b = after.replace(/\r\n?/g, '\n').split('\n');
  if (a.length > MAX_LINES || b.length > MAX_LINES) {
    return before === after
      ? a.map((text) => ({ kind: 'same', text }))
      : [...a.map((text) => ({ kind: 'removed' as const, text })), ...b.map((text) => ({ kind: 'added' as const, text }))];
  }
  // lcs[i][j] = length of the common subsequence of a[i..] and b[j..].
  const lcs: Uint16Array[] = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i]![j] = a[i] === b[j] ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ kind: 'same', text: a[i]! });
      i++;
      j++;
    } else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) {
      out.push({ kind: 'removed', text: a[i++]! });
    } else {
      out.push({ kind: 'added', text: b[j++]! });
    }
  }
  while (i < a.length) out.push({ kind: 'removed', text: a[i++]! });
  while (j < b.length) out.push({ kind: 'added', text: b[j++]! });
  return out;
}

export const hasChanges = (lines: DiffLine[]) => lines.some((line) => line.kind !== 'same');

/**
 * Reads a unified diff written by the server (`--- a/`, `+++ b/`, `@@` hunks).
 * File headers are dropped; each hunk header becomes a `same` line, so the
 * gap between hunks stays visible.
 */
export function parseUnifiedDiff(diff: string): DiffLine[] {
  const out: DiffLine[] = [];
  let inHunk = false;
  for (const line of diff.replace(/\r\n?/g, '\n').split('\n')) {
    // Headers only come before the first hunk; later, "--- x" is a removed "-- x".
    if (!inHunk && (line.startsWith('--- ') || line.startsWith('+++ '))) continue;
    if (line.startsWith('@@')) {
      inHunk = true;
      out.push({ kind: 'same', text: line });
    } else if (line.startsWith('+')) out.push({ kind: 'added', text: line.slice(1) });
    else if (line.startsWith('-')) out.push({ kind: 'removed', text: line.slice(1) });
    else if (line.startsWith(' ')) out.push({ kind: 'same', text: line.slice(1) });
    else if (line.startsWith('\\')) continue; // "\ No newline at end of file"
  }
  return out;
}

export type FileDiff = { path: string; status: 'added' | 'deleted' | 'modified'; lines: DiffLine[] };

/**
 * Splits a multi-file `git diff` into one entry per file. Binary files keep an
 * empty `lines`. Paths come from the `diff --git a/x b/x` header.
 */
export function splitGitDiff(diff: string): FileDiff[] {
  const files: FileDiff[] = [];
  const text = diff.replace(/\r\n?/g, '\n');
  const blocks = text.split(/^(?=diff --git )/m).filter((block) => block.startsWith('diff --git '));
  for (const block of blocks) {
    const header = block.slice(0, block.indexOf('\n') === -1 ? block.length : block.indexOf('\n'));
    const match = /^diff --git a\/(.+) b\/(.+)$/.exec(header);
    const path = match?.[2] ?? header.replace('diff --git ', '');
    const status = /^new file mode/m.test(block) ? 'added' : /^deleted file mode/m.test(block) ? 'deleted' : 'modified';
    files.push({ path, status, lines: parseUnifiedDiff(block.slice(header.length + 1)) });
  }
  return files;
}
