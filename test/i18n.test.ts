import { describe, expect, it } from '@jest/globals';
import { readFileSync, readdirSync } from 'node:fs';
import { createTranslate, localeFromPath, localizePath, stripLocale } from '../src/i18n/core';
import { appEs } from '../src/i18n/es-app';
import { pricingFaqs, workspaceRows } from '../src/data/pricing';
import { STATE_TEXT } from '../src/components/islands/app/billing';
import { pagesEs } from '../src/i18n/es-pages';
import { ERROR_TEXT } from '../src/lib/api';
import { TOOL_TEXT } from '../src/components/islands/app/agents';
import { EVALUATION_STATUS } from '../src/components/islands/app/agent-lab';
import { CLOSED_TEXT } from '../src/components/islands/invite-accept';
import { SETUP_ERRORS } from '../src/components/islands/app/github';
import { LINK_TYPES, PRIORITIES } from '../src/components/islands/app/kanban';
import { ROLE_LABELS } from '../src/components/islands/app/members';
import { PROBLEMS } from '../src/components/islands/app/workflow-editor';
import { NODE_LABELS } from '../src/components/islands/app/node-types';
import { CHANGE_TEXT, MIGRATION_STATUS } from '../src/components/islands/app/erd-lab';
import { PLAN_STATUS } from '../src/components/islands/app/planner';
import { CODER_EVENT_TEXT, CODER_STATUS } from '../src/components/islands/app/coder';
import { CONNECTION_REASON, EVENT_TEXT } from '../src/components/islands/app/team-admin';
import { appSections } from '../src/data/site';
import { ESTIMATES, RUN_TEXT, STEP_TEXT, TRIAGE } from '../src/lib/landing-demo';

/** Texts the islands translate through a variable, so the literal scan below misses them. */
const extraTexts: string[] = [
  'Create workflow',
  'Publish version',
  'Start run',
  ...Object.values(PROBLEMS),
  ...Object.values(NODE_LABELS),
  ...Object.values(CHANGE_TEXT),
  ...Object.values(MIGRATION_STATUS),
  ...Object.values(PLAN_STATUS),
  ...Object.values(CODER_STATUS),
  ...Object.values(CODER_EVENT_TEXT),
  ...Object.values(EVENT_TEXT),
  ...Object.values(CONNECTION_REASON),
  ...Object.values(TOOL_TEXT).flatMap((tool) => [tool.label, tool.description]),
  ...Object.values(SETUP_ERRORS),
  ...PRIORITIES.map((item) => item.label),
  ...LINK_TYPES.map((item) => item.label),
  ...Object.values(ROLE_LABELS),
  ...Object.values(EVALUATION_STATUS),
  ...Object.values(CLOSED_TEXT),
  ...Object.values(STATE_TEXT),
  // Landing page examples.
  ...TRIAGE.map((node) => node.label),
  ...Object.values(STEP_TEXT),
  ...Object.values(RUN_TEXT),
  ...ESTIMATES.map((item) => item.label),
];

/** Words written the same in both languages. */
const SAME = new Set(['Legal', 'Kanban', 'Intelligence Labs', 'Scale+']);

function literals(source: string): string[] {
  return [...source.matchAll(/\bt\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g)].map((match) =>
    (match[1] ?? match[2] ?? '').replace(/\\(['"])/g, '$1'),
  );
}

describe('locale paths', () => {
  it('reads, adds and removes the prefix', () => {
    expect(localeFromPath('/es/dashboard')).toBe('es');
    expect(localeFromPath('/essays')).toBe('en');
    expect(stripLocale('/es')).toBe('/');
    expect(localizePath('/dashboard?id=1', 'es')).toBe('/es/dashboard?id=1');
    expect(localizePath('/es/dashboard', 'en')).toBe('/dashboard');
    expect(localizePath('/', 'es')).toBe('/es');
    expect(localizePath('https://example.com', 'es')).toBe('https://example.com');
  });

  it('fills variables and falls back to English', () => {
    const t = createTranslate('es', { 'Hi {name}': 'Hola {name}' });
    expect(t('Hi {name}', { name: 'Ana' })).toBe('Hola Ana');
    expect(t('Missing')).toBe('Missing');
  });
});

describe('Spanish copy', () => {
  it('covers every text the pages and islands translate', () => {
    const missing: string[] = [];
    for (const file of readdirSync('src', { recursive: true, encoding: 'utf8' })) {
      if (!/\.(astro|tsx?)$/.test(file) || file.startsWith('i18n')) continue;
      // Islands only ship es-app; pages can use both dictionaries.
      const dictionary = file.endsWith('.astro') ? { ...appEs, ...pagesEs } : appEs;
      for (const text of literals(readFileSync(`src/${file}`, 'utf8'))) {
        if (!(text in dictionary) && !SAME.has(text)) missing.push(`${file}: ${text}`);
      }
    }
    // Pricing copy reaches the page through variables (src/data/pricing.ts).
    for (const text of [...pricingFaqs.flatMap((item) => [item.q, item.a]), ...workspaceRows]) {
      if (!(text in pagesEs) && !(text in appEs)) missing.push(`pricing: ${text}`);
    }
    for (const text of Object.values(ERROR_TEXT)) if (!(text in appEs)) missing.push(`errors: ${text}`);
    for (const text of extraTexts) if (!(text in appEs) && !SAME.has(text)) missing.push(`dynamic: ${text}`);
    // Section titles and descriptions reach the pages through a variable too.
    for (const section of appSections) {
      for (const text of [section.title, section.description]) {
        if (!(text in pagesEs) && !(text in appEs)) missing.push(`sections: ${text}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
