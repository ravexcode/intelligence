import { describe, expect, it } from '@jest/globals';
import { diffLines, hasChanges } from '../src/lib/diff';
import { dropIndex, dueFromInput, dueToInput, isOverdue, parseLabels } from '../src/components/islands/app/kanban';
import { canChange, canRemove, rolesFor } from '../src/components/islands/app/members';
import { configChanges } from '../src/components/islands/app/agent-lab';
import type { AgentVersion, Board, Member } from '../src/lib/api';

describe('diffLines', () => {
  it('marks added, removed and unchanged lines in order', () => {
    expect(diffLines('a\nb\nc', 'a\nc\nd')).toEqual([
      { kind: 'same', text: 'a' },
      { kind: 'removed', text: 'b' },
      { kind: 'same', text: 'c' },
      { kind: 'added', text: 'd' },
    ]);
  });

  it('treats CRLF like LF and reports no changes for equal texts', () => {
    expect(hasChanges(diffLines('x\r\ny', 'x\ny'))).toBe(false);
    expect(hasChanges(diffLines('x', 'y'))).toBe(true);
  });
});

const board = (cards: [string, string, number][]): Board => ({
  id: 'b1',
  name: 'B',
  description: null,
  columns: [
    { id: 'c1', name: 'To do', position: 0 },
    { id: 'c2', name: 'Done', position: 1 },
  ],
  cards: cards.map(([id, columnId, position]) => ({ id, columnId, position, title: id, description: null, priority: 'MEDIUM', labels: [], version: 1, updatedAt: '' })),
});

describe('kanban helpers', () => {
  const b = board([
    ['k1', 'c1', 0],
    ['k2', 'c1', 1],
    ['k3', 'c1', 2],
    ['k4', 'c2', 0],
  ]);

  it('computes the drop index without the dragged card', () => {
    expect(dropIndex(b, 'k1', 'c1', 'k3')).toBe(1); // Before k3, with k1 taken out.
    expect(dropIndex(b, 'k3', 'c1', 'k1')).toBe(0);
    expect(dropIndex(b, 'k1', 'c2', null)).toBe(1); // End of Done.
    expect(dropIndex(b, 'k4', 'c1', 'k2')).toBe(1);
  });

  it('cleans labels', () => {
    expect(parseLabels(' auth, ui ,auth,, ')).toEqual(['auth', 'ui']);
    expect(parseLabels('x'.repeat(50))).toEqual(['x'.repeat(40)]);
  });

  it('keeps the chosen day across time zones and spots overdue cards', () => {
    expect(dueToInput(dueFromInput('2026-12-24'))).toBe('2026-12-24');
    expect(dueFromInput('')).toBeNull();
    const now = new Date(2026, 11, 21, 9);
    expect(isOverdue(new Date(2026, 11, 20, 12).toISOString(), now)).toBe(true);
    expect(isOverdue(new Date(2026, 11, 21, 12).toISOString(), now)).toBe(false);
    expect(isOverdue(null, now)).toBe(false);
  });
});

describe('member permissions (same rules as the backend)', () => {
  const member = (id: string, role: Member['role']): Member => ({ id, email: `${id}@x.dev`, role, joinedAt: '' });

  it('only an owner offers the owner role', () => {
    expect(rolesFor('OWNER')).toContain('OWNER');
    expect(rolesFor('ADMIN')).toEqual(['ADMIN', 'MEMBER', 'VIEWER']);
  });

  it('admins manage everyone but owners; nobody edits their own role; anyone can leave', () => {
    expect(canChange('ADMIN', member('u2', 'MEMBER'), 'u1')).toBe(true);
    expect(canChange('ADMIN', member('u2', 'OWNER'), 'u1')).toBe(false);
    expect(canChange('OWNER', member('u2', 'OWNER'), 'u1')).toBe(true);
    expect(canChange('OWNER', member('u1', 'OWNER'), 'u1')).toBe(false);
    expect(canChange('MEMBER', member('u2', 'VIEWER'), 'u1')).toBe(false);
    expect(canRemove('VIEWER', member('u1', 'VIEWER'), 'u1')).toBe(true);
    expect(canRemove('VIEWER', member('u2', 'VIEWER'), 'u1')).toBe(false);
  });
});

describe('configChanges', () => {
  const version = (extra: Partial<AgentVersion>): AgentVersion => ({
    id: 'v',
    version: 1,
    instructions: 'x',
    model: 'm1',
    fallbackModel: null,
    tools: ['a', 'b'],
    maxSteps: 10,
    timeoutMs: 120_000,
    maxCost: null,
    temperature: null,
    note: null,
    createdAt: '',
    ...extra,
  });

  it('lists only the settings that differ', () => {
    const t = (text: string) => text;
    expect(configChanges(t, version({}), version({ tools: ['b', 'a'] }))).toEqual([]);
    expect(configChanges(t, version({}), version({ model: 'm2', maxSteps: 20 }))).toEqual([
      ['Model', 'm1', 'm2'],
      ['Max steps', '10', '20'],
    ]);
  });
});
