import { describe, expect, it } from '@jest/globals';
import { allConfirmed, changeText } from '../src/components/islands/app/erd-lab';
import { isPlanning } from '../src/components/islands/app/planner';
import { formatSize } from '../src/components/islands/app/library';
import { parseHeaders, webhookProvider } from '../src/components/islands/app/team-admin';
import { createTranslate } from '../src/i18n/core';
import { appEs } from '../src/i18n/es-app';

const en = createTranslate('en', {});
const es = createTranslate('es', appEs);

describe('ERD changes', () => {
  it('describes changes from their kind, not the Spanish server reason', () => {
    expect(changeText(en, { kind: 'drop_column', table: 'User', column: 'email', destructive: true, reason: 'Borra la columna' })).toBe('Drop column User.email');
    expect(changeText(en, { kind: 'create_table', table: { name: 'Card' }, destructive: false })).toBe('Create table Card');
    expect(changeText(es, { kind: 'drop_table', table: 'User', destructive: true })).toBe('Borrar la tabla User');
    expect(changeText(en, { kind: 'add_enum_value', enum: 'Role', value: 'OWNER', destructive: false })).toBe('Add OWNER to enum Role');
    expect(changeText(en, { kind: 'something_new', destructive: false })).toBe('something_new');
  });

  it('approves a destructive migration only when every name is confirmed', () => {
    expect(allConfirmed(['User', 'Role'], new Set(['User']))).toBe(false);
    expect(allConfirmed(['User', 'Role'], new Set(['Role', 'User']))).toBe(true);
    expect(allConfirmed([], new Set())).toBe(true);
  });
});

describe('Planner', () => {
  it('keeps polling only while the worker plans', () => {
    expect(isPlanning('DRAFT')).toBe(true);
    expect(isPlanning('PLANNING')).toBe(true);
    for (const status of ['NEEDS_INPUT', 'READY', 'APPROVED', 'REJECTED', 'FAILED'] as const) expect(isPlanning(status)).toBe(false);
  });
});

describe('Files', () => {
  it('formats sizes', () => {
    expect(formatSize(512, 'en')).toBe('512 B');
    expect(formatSize(1536, 'en')).toBe('1.5 KB');
    expect(formatSize(5 * 1024 * 1024, 'en')).toBe('5 MB');
  });
});

describe('Team settings', () => {
  it('reads MCP headers one per line', () => {
    expect(parseHeaders('')).toEqual({});
    expect(parseHeaders('Authorization: Bearer abc\nX-Team: 1')).toEqual({ Authorization: 'Bearer abc', 'X-Team': '1' });
    expect(parseHeaders('Authorization Bearer abc')).toBeNull();
    expect(parseHeaders('Bad Name: x')).toBeNull();
    expect(parseHeaders('Empty:')).toBeNull();
  });

  it('accepts only Slack and Discord incoming webhooks', () => {
    expect(webhookProvider('https://hooks.slack.com/services/T0/B0/xyz')).toBe('slack');
    expect(webhookProvider('https://discord.com/api/webhooks/123/abc_DEF')).toBe('discord');
    expect(webhookProvider('http://hooks.slack.com/services/T0/B0/xyz')).toBeNull();
    expect(webhookProvider('https://example.com/hook')).toBeNull();
  });
});
