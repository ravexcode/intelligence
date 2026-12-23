import { describe, expect, it } from '@jest/globals';
import type { InvitationPreview } from '../src/lib/api';
import { previewState } from '../src/components/islands/invite-accept';
import { budgetShare, isLimits, parseBudget, parseThresholds } from '../src/components/islands/app/workspace-settings';
import { columnType, documentStats, erdIssuesFromError, importDetail, primaryKeyOf, relationLabel } from '../src/components/islands/app/erd';
import { canRetry } from '../src/components/islands/app/runs';

const preview = (extra: Partial<InvitationPreview> = {}): InvitationPreview => ({
  workspace: { name: 'Acme', slug: 'acme' },
  role: 'MEMBER',
  email: 'a**@example.com',
  status: 'PENDING',
  expiresAt: '2026-12-30T00:00:00.000Z',
  invitedBy: { name: 'Ana' },
  ...extra,
});
const now = Date.parse('2026-12-22T00:00:00.000Z');

describe('previewState', () => {
  it('is open while pending and before it expires', () => {
    expect(previewState(preview(), now)).toBe('open');
  });

  it('treats a pending invitation past its date as expired, like the server does on accept', () => {
    expect(previewState(preview({ expiresAt: '2026-12-21T00:00:00.000Z' }), now)).toBe('expired');
    expect(previewState(preview({ status: 'EXPIRED' }), now)).toBe('expired');
  });

  it('reports accepted and revoked links', () => {
    expect(previewState(preview({ status: 'ACCEPTED' }), now)).toBe('accepted');
    expect(previewState(preview({ status: 'REVOKED' }), now)).toBe('revoked');
  });
});

describe('workspace limits', () => {
  it('reads thresholds the server accepts and refuses the rest', () => {
    expect(parseThresholds('80, 50 100')).toEqual([50, 80, 100]);
    expect(parseThresholds('')).toEqual([]);
    expect(parseThresholds('50, 50')).toBeNull();
    expect(parseThresholds('0')).toBeNull();
    expect(parseThresholds('101')).toBeNull();
    expect(parseThresholds('12.5')).toBeNull();
    expect(parseThresholds('10,20,30,40,50,60')).toBeNull();
  });

  it('reads the budget as the server regex does; empty means no limit', () => {
    expect(parseBudget('')).toBeNull();
    expect(parseBudget(' 25 ')).toBe('25');
    expect(parseBudget('12,50')).toBe('12.50');
    expect(parseBudget('0.123456')).toBe('0.123456');
    expect(parseBudget('-1')).toBeUndefined();
    expect(parseBudget('1.1234567')).toBeUndefined();
    expect(parseBudget('abc')).toBeUndefined();
  });

  it('computes the share of the budget, capped at 100', () => {
    expect(budgetShare({ monthlyBudget: null, spent: '3' })).toBeNull();
    expect(budgetShare({ monthlyBudget: '10', spent: '2.5' })).toBe(25);
    expect(budgetShare({ monthlyBudget: '10', spent: '30' })).toBe(100);
    expect(budgetShare({ monthlyBudget: '0', spent: '0' })).toBe(100);
  });

  it('accepts only a real limits body', () => {
    expect(isLimits({ data: [] })).toBe(false);
    expect(isLimits(null)).toBe(false);
    expect(isLimits({ monthlyBudget: null, hardStop: true, alertThresholds: [50], period: { start: 'x', end: 'y' }, spent: '0', remaining: null, exhausted: false, updatedAt: null, alerts: [] })).toBe(true);
  });
});

describe('runs', () => {
  it('offers retry on failed or cancelled runs to members and above', () => {
    expect(canRetry('MEMBER', 'FAILED')).toBe(true);
    expect(canRetry('OWNER', 'CANCELLED')).toBe(true);
    expect(canRetry('VIEWER', 'FAILED')).toBe(false);
    expect(canRetry('ADMIN', 'SUCCEEDED')).toBe(false);
    expect(canRetry('ADMIN', 'RUNNING')).toBe(false);
  });
});

describe('ERD helpers', () => {
  const user = {
    name: 'User',
    columns: [
      { name: 'id', type: 'String', primaryKey: true, default: 'uuid()', dbType: 'Uuid' },
      { name: 'role', type: 'Role' },
      { name: 'tags', type: 'String', list: true },
      { name: 'bio', type: 'String', nullable: true },
    ],
  };

  it('writes column types the way Prisma does', () => {
    expect(user.columns.map(columnType)).toEqual(['String @db.Uuid', 'Role', 'String[]', 'String?']);
  });

  it('prefers a composite key over column flags', () => {
    expect(primaryKeyOf(user)).toEqual(['id']);
    expect(primaryKeyOf({ ...user, primaryKey: ['role', 'bio'] })).toEqual(['role', 'bio']);
  });

  it('labels single and composite relations', () => {
    expect(relationLabel({ fromTable: 'Card', fromColumns: ['boardId'], toTable: 'Board', toColumns: ['id'] })).toBe('Card.boardId → Board.id');
    expect(relationLabel({ fromTable: 'A', fromColumns: ['x', 'y'], toTable: 'B', toColumns: ['x', 'y'] })).toBe('A.(x, y) → B.(x, y)');
  });

  it('counts tables, columns, relations and enums', () => {
    expect(documentStats({ tables: [user], enums: [{ name: 'Role', values: ['A'] }], relations: [] })).toEqual({ tables: 1, columns: 4, relations: 0, enums: 1 });
  });

  it('reads the problems the server puts in an ERD_INVALID message, and the detail of a parse error', () => {
    const issues = [{ path: 'tables.0', message: 'La tabla User está repetida' }];
    expect(erdIssuesFromError({ status: 422, code: 'ERD_INVALID', message: JSON.stringify(issues) })).toEqual(issues);
    expect(erdIssuesFromError({ status: 422, code: 'ERD_INVALID', message: 'not json' })).toBeNull();
    expect(erdIssuesFromError({ status: 422, code: 'VALIDATION_ERROR', message: '[]' })).toBeNull();
    expect(importDetail({ status: 422, code: 'PRISMA_PARSE_ERROR', message: 'Campo inválido "x" (línea 3)' })).toBe('Campo inválido "x" (línea 3)');
    expect(importDetail({ status: 409, code: 'ERD_VERSION_CONFLICT', message: 'x' })).toBe('');
  });
});
