import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { webcrypto } from 'node:crypto';
import { API_URL, api, errorMessage, mcpToolOptions, mcpUrlAllowed, type ApiError, type McpServer } from '../src/lib/api';
import { buildScene, parseScene, type Step } from '../src/lib/scene';
import { configChanges } from '../src/components/islands/app/agent-lab';
import { NODE_LABELS } from '../src/components/islands/app/node-types';
import { PROBLEMS } from '../src/components/islands/app/workflow-editor';
import { createTranslate } from '../src/i18n/core';
import { appEs } from '../src/i18n/es-app';

/** Z6 (subworkflows, parallel branches), MCP tools per agent, x-request-id header. */

Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const parallel: Step[] = [
  { id: 't', type: 'trigger', name: 'Start', config: { event: 'manual' }, next: [{ to: 'p' }] },
  { id: 'p', type: 'parallel', name: 'Fan out', config: {}, next: [{ to: 'a' }, { to: 's' }] },
  { id: 'a', type: 'agent', name: 'Writer', config: { prompt: 'x', model: 'm' }, next: [{ to: 'j' }] },
  { id: 's', type: 'subworkflow', name: 'Review', config: { workflowId: '7d5c0f4e-2b7a-4a52-9d55-0f6c1f2d8a11', version: 2, input: '{"q": "{{last}}"}' }, next: [{ to: 'j' }] },
  { id: 'j', type: 'join', name: 'Join', config: {}, next: [{ to: 'o' }] },
  { id: 'o', type: 'output', name: 'End', config: { name: 'result' }, next: [] },
];

describe('Z6 editor', () => {
  it('parallel, join and subworkflow steps survive a round trip through Excalidraw', () => {
    const scene = buildScene(parallel);
    expect(parseScene(scene)).toEqual(parallel);
    const shapes = scene.elements.filter((element) => element.customData?.nodeType);
    expect(shapes.map((element) => [element.customData?.nodeType, element.type])).toEqual([
      ['trigger', 'ellipse'],
      ['parallel', 'rectangle'],
      ['agent', 'rectangle'],
      ['subworkflow', 'rectangle'],
      ['join', 'rectangle'],
      ['output', 'ellipse'],
    ]);
    expect(scene.elements.filter((element) => element.type === 'arrow' && element.startBinding?.elementId === 'p')).toHaveLength(2);
  });

  it('has a label and a Spanish text for every step type and the new problems', () => {
    for (const text of [...Object.values(NODE_LABELS), PROBLEMS.INVALID_PARALLEL, PROBLEMS.INVALID_SUBWORKFLOW]) {
      expect(appEs[text as string]).toBeTruthy();
    }
  });

  it('reads the parent and the children of a run', async () => {
    const body = {
      id: 'r',
      status: 'SUCCEEDED',
      parentRunId: 'parent',
      children: [{ id: 'c', status: 'FAILED', parentStepId: 's1', cost: '0', createdAt: '', finishedAt: null, workflow: { id: 'w', name: 'Child', version: 3 } }],
    };
    globalThis.fetch = jest.fn(async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => body })) as unknown as typeof fetch;
    const run = await api.run('r');
    expect(run.parentRunId).toBe('parent');
    expect(run.children?.[0]?.workflow.version).toBe(3);
  });
});

describe('MCP tools per agent', () => {
  const server = (extra: Partial<McpServer>): McpServer => ({
    id: 'srv',
    name: 'Docs',
    origin: 'https://mcp.example.com',
    urlRejected: false,
    hasHeaders: false,
    allowedTools: ['search', 'fetch'],
    enabled: true,
    createdAt: '',
    ...extra,
  });

  it('offers only the tools an admin allowed, as serverId:tool', () => {
    expect(mcpToolOptions([server({}), server({ id: 'off', name: 'Off', enabled: false, allowedTools: ['x'] })])).toEqual([
      { ref: 'srv:search', serverId: 'srv', serverName: 'Docs', serverEnabled: true, tool: 'search' },
      { ref: 'srv:fetch', serverId: 'srv', serverName: 'Docs', serverEnabled: true, tool: 'fetch' },
      { ref: 'off:x', serverId: 'off', serverName: 'Off', serverEnabled: false, tool: 'x' },
    ]);
  });

  it('loads the choosable tools of an agent', async () => {
    const seen: string[] = [];
    globalThis.fetch = jest.fn(async (url: string | URL | Request) => {
      seen.push(String(url));
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ mode: 'none', data: [], stale: [] }) };
    }) as unknown as typeof fetch;
    await expect(api.agentMcpTools('a1')).resolves.toEqual({ mode: 'none', data: [], stale: [] });
    expect(seen).toEqual([`${API_URL}/agents/a1/mcp-tools`]);
  });

  it('compares the MCP choice of two versions; an empty or missing list means no MCP tool (R2)', () => {
    const t = (text: string) => text;
    const version = (mcpTools?: string[]) => ({
      id: 'v',
      version: 1,
      instructions: 'x',
      model: 'm',
      fallbackModel: null,
      tools: ['mcp'],
      maxSteps: 10,
      timeoutMs: 1000,
      maxCost: null,
      temperature: null,
      note: null,
      createdAt: '',
      ...(mcpTools ? { mcpTools } : {}),
    });
    expect(configChanges(t, version(), version([]))).toEqual([]);
    expect(configChanges(t, version(), version(['srv:search']))).toEqual([['MCP tools', 'No MCP tools', 'search']]);
    expect(configChanges(createTranslate('es', appEs), version([]), version(['srv:search']))[0]?.[1]).toBe('Ninguna herramienta MCP');
  });

  it('maps the selection errors to plain text', () => {
    expect(errorMessage({ status: 422, code: 'MCP_TOOL_REQUIRES_MCP', message: 'x' })).toBe('Allow the MCP servers tool to choose MCP tools.');
    expect(errorMessage({ status: 422, code: 'MCP_TOOL_NOT_ALLOWED', message: 'x' }, createTranslate('es', appEs))).toBe(
      'Algunas herramientas MCP ya no están permitidas en este workspace. Revisa la lista.',
    );
  });

  it('R1: refuses credentials in the server URL, like the backend', () => {
    expect(mcpUrlAllowed('https://mcp.example.com:8443/tenant/sse?region=eu')).toBe(true);
    for (const url of [
      'http://mcp.example.com/mcp',
      'https://user:pass@mcp.example.com/mcp',
      'https://mcp.example.com/mcp?token=x',
      'https://mcp.example.com/mcp?api_key=x',
      'https://mcp.example.com/mcp#access_token=x',
      'not a url',
    ]) {
      expect(mcpUrlAllowed(url)).toBe(false);
    }
    expect(errorMessage({ status: 422, code: 'MCP_URL_REJECTED', message: 'x' }, createTranslate('es', appEs))).toMatch(/^La URL de este servidor lleva credenciales/);
  });
});

describe('x-request-id', () => {
  it('takes the reference from the exposed header when the body has none', async () => {
    globalThis.fetch = jest.fn(async () => ({
      ok: false,
      status: 502,
      statusText: 'Bad Gateway',
      headers: { get: (name: string) => (name.toLowerCase() === 'x-request-id' ? 'req-hdr' : null) },
      json: async () => {
        throw new SyntaxError('not json');
      },
    })) as unknown as typeof fetch;
    const error = await api.run('r').catch((reason: unknown) => reason as ApiError);
    expect(error).toMatchObject({ status: 502, requestId: 'req-hdr' });
  });
});
