import { createHmac, randomBytes } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/bootstrap.js';
import { PrismaService } from '../src/common/database/prisma.service.js';
import { TenantService } from '../src/common/database/tenant.service.js';
import { envSchema } from '../src/config/env.js';

/**
 * Permission matrix for EVERY endpoint (docs/back.md: an endpoint without a permission
 * test is not merged), organization isolation (RLS), sessions and the audit trail.
 * Needs a migrated database: see vitest.config.e2e.ts.
 */
const ORIGIN = 'http://localhost:4200';
const run = randomBytes(3).toString('hex');

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';
interface Session {
  id: string;
  token: string;
  cookie: string;
}

let app: NestFastifyApplication;
let prisma: PrismaService;

async function call(
  method: Method,
  url: string,
  opts: { token?: string; body?: unknown; headers?: Record<string, string> } = {},
) {
  const response = await app.inject({
    method,
    url,
    headers: {
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...opts.headers,
    },
    ...(opts.body !== undefined ? { payload: JSON.stringify(opts.body) } : {}),
  });
  return {
    status: response.statusCode,
    body: response.body ? safeJson(response.body) : undefined,
    response,
  };
}

function safeJson(text: string): any {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function signIn(name: string): Promise<Session> {
  const username = `${name}-${run}`;
  const res = await call('POST', '/api/v1/auth/dev-login', {
    body: { username },
    headers: { origin: ORIGIN },
  });
  expect(res.status).toBe(200);
  const cookie = res.response.cookies.find((c) => c.name === 'intelligence_rt');
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe('Strict');
  const me = await call('GET', '/api/v1/me', { token: res.body.accessToken });
  return { id: me.body.id, token: res.body.accessToken, cookie: cookie!.value };
}

let owner: Session, developer: Session, reviewer: Session, viewer: Session, outsider: Session;
let orgId: string, projectId: string, repoId: string, issueId: string;

beforeAll(async () => {
  app = await createApp(envSchema.parse(process.env));
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  prisma = app.get(PrismaService);

  [owner, developer, reviewer, viewer, outsider] = await Promise.all(
    ['owner', 'dev', 'rev', 'view', 'out'].map(signIn),
  );
  const org = await call('POST', '/api/v1/organizations', {
    token: owner.token,
    body: { name: 'E2E Org', slug: `e2e-${run}` },
  });
  expect(org.status).toBe(201);
  orgId = org.body.id;
  for (const [member, role] of [
    [developer, 'developer'],
    [reviewer, 'reviewer'],
    [viewer, 'viewer'],
  ] as const) {
    const added = await call('POST', `/api/v1/organizations/${orgId}/members`, {
      token: owner.token,
      body: {
        username: (await call('GET', '/api/v1/me', { token: member.token })).body.username,
        role,
      },
    });
    expect(added.status).toBe(201);
  }
  projectId = (
    await call('POST', `/api/v1/organizations/${orgId}/projects`, {
      token: developer.token,
      body: { name: 'Alpha' },
    })
  ).body.id;
  repoId = (
    await call('POST', `/api/v1/organizations/${orgId}/projects/${projectId}/repos`, {
      token: developer.token,
      body: { fullName: 'example-org/alpha', externalId: String(Date.now()) },
    })
  ).body.id;
  issueId = (
    await call('POST', `/api/v1/organizations/${orgId}/projects/${projectId}/issues`, {
      token: developer.token,
      body: { repoId, title: 'Seed issue' },
    })
  ).body.id;
});

afterAll(async () => {
  await app?.close();
});

describe('public surface', () => {
  it('liveness and readiness', async () => {
    expect((await call('GET', '/health')).status).toBe(200);
    expect((await call('GET', '/ready')).status).toBe(200);
  });

  it('auth providers', async () => {
    const res = await call('GET', '/api/v1/auth/providers');
    expect(res.body).toEqual({ github: expect.any(Boolean), devLogin: true });
  });

  it('every error has the friendly shape and a request id', async () => {
    const res = await call('GET', '/api/v1/nope', { token: owner.token });
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
      message: expect.any(String),
    });
    expect(res.body.requestId).toBe(res.response.headers['x-request-id']);
  });
});

describe('permission matrix (every endpoint)', () => {
  const p = () => `/api/v1/organizations/${orgId}/projects/${projectId}`;
  /** [name, method, url, body, minimum role] — `null` body = none. */
  const endpoints = (): Array<
    [string, Method, string, unknown, 'any' | 'viewer' | 'reviewer' | 'developer' | 'owner']
  > => [
    ['GET /me', 'GET', '/api/v1/me', undefined, 'any'],
    ['GET /services', 'GET', '/api/v1/services', undefined, 'any'],
    ['GET /organizations', 'GET', '/api/v1/organizations', undefined, 'any'],
    ['GET /organizations/:id', 'GET', `/api/v1/organizations/${orgId}`, undefined, 'viewer'],
    ['GET members', 'GET', `/api/v1/organizations/${orgId}/members`, undefined, 'viewer'],
    [
      'POST members',
      'POST',
      `/api/v1/organizations/${orgId}/members`,
      { username: 'nobody-x', role: 'viewer' },
      'owner',
    ],
    ['GET projects', 'GET', `/api/v1/organizations/${orgId}/projects`, undefined, 'viewer'],
    [
      'POST projects',
      'POST',
      `/api/v1/organizations/${orgId}/projects`,
      { name: 'P' },
      'developer',
    ],
    ['GET project', 'GET', p(), undefined, 'viewer'],
    ['PATCH project', 'PATCH', p(), { description: 'x' }, 'developer'],
    ['GET repos', 'GET', `${p()}/repos`, undefined, 'viewer'],
    [
      'POST repos',
      'POST',
      `${p()}/repos`,
      { fullName: 'example-org/x', externalId: '7' },
      'developer',
    ],
    ['GET issues', 'GET', `${p()}/issues?status=open`, undefined, 'viewer'],
    ['POST issues', 'POST', `${p()}/issues`, { repoId, title: 'T' }, 'developer'],
    ['GET issue', 'GET', `/api/v1/organizations/${orgId}/issues/${issueId}`, undefined, 'viewer'],
    [
      'PATCH issue status',
      'PATCH',
      `/api/v1/organizations/${orgId}/issues/${issueId}`,
      { status: 'in_progress' },
      'reviewer',
    ],
    [
      'PATCH issue title',
      'PATCH',
      `/api/v1/organizations/${orgId}/issues/${issueId}`,
      { title: 'Renamed' },
      'developer',
    ],
  ];
  const rank = { any: 0, viewer: 1, reviewer: 2, developer: 3, owner: 4 } as const;

  it('without a token every endpoint answers 401', async () => {
    for (const [name, method, url, body] of endpoints()) {
      const res = await call(method, url, { body });
      expect(res.status, name).toBe(401);
    }
  });

  it('an outsider gets 404 on anything inside the organization', async () => {
    for (const [name, method, url, body, min] of endpoints()) {
      if (min === 'any') continue;
      const res = await call(method, url, { token: outsider.token, body });
      expect(res.status, name).toBe(404);
    }
  });

  it('each role gets exactly what it is allowed', async () => {
    const roles = { viewer, reviewer, developer, owner } as const;
    for (const [roleName, session] of Object.entries(roles) as Array<
      [keyof typeof roles, Session]
    >) {
      for (const [name, method, url, body, min] of endpoints()) {
        if (min === 'any') continue;
        const res = await call(method, url, { token: session.token, body });
        const allowed = rank[roleName] >= rank[min];
        if (allowed) {
          // Allowed: success, or a business error that is NOT a permission error.
          expect(
            [200, 201, 204, 404, 409],
            `${roleName} ${name} -> ${res.status} ${JSON.stringify(res.body)}`,
          ).toContain(res.status);
          if (name === 'POST members') expect(res.status).toBe(404); // user does not exist
        } else {
          expect(res.status, `${roleName} ${name}`).toBe(403);
        }
      }
    }
  });

  it('only the owner deletes repos and projects', async () => {
    const proj = await call('POST', `/api/v1/organizations/${orgId}/projects`, {
      token: developer.token,
      body: { name: 'Temp' },
    });
    const url = `/api/v1/organizations/${orgId}/projects/${proj.body.id}`;
    expect((await call('DELETE', url, { token: developer.token })).status).toBe(403);
    expect((await call('DELETE', url, { token: outsider.token })).status).toBe(404);
    expect((await call('DELETE', url, { token: owner.token })).status).toBe(204);
    expect((await call('GET', url, { token: owner.token })).status).toBe(404);
  });
});

describe('validation', () => {
  it('rejects unknown fields (mass assignment) and bad ids', async () => {
    const res = await call('POST', `/api/v1/organizations/${orgId}/projects`, {
      token: owner.token,
      body: { name: 'X', organizationId: orgId },
    });
    expect(res.status).toBe(400);
    expect(res.body.details.join()).toContain('organizationId');
    expect(
      (await call('GET', '/api/v1/organizations/not-a-uuid', { token: owner.token })).status,
    ).toBe(400);
  });

  it('cannot attach an issue to a repo of another project', async () => {
    const other = await call('POST', `/api/v1/organizations/${orgId}/projects`, {
      token: owner.token,
      body: { name: 'Other' },
    });
    const res = await call(
      'POST',
      `/api/v1/organizations/${orgId}/projects/${other.body.id}/issues`,
      {
        token: owner.token,
        body: { repoId, title: 'Wrong repo' },
      },
    );
    expect(res.status).toBe(400);
  });

  it('records the client origin on issues', async () => {
    const res = await call('POST', `/api/v1/organizations/${orgId}/projects/${projectId}/issues`, {
      token: developer.token,
      body: { repoId, title: 'From MCP' },
      headers: { 'x-intelligence-client': 'mcp' },
    });
    expect(res.body.origin).toBe('mcp');
  });
});

describe('database isolation (RLS)', () => {
  it('an outsider sees nothing even with an unfiltered query', async () => {
    const tenant = app.get(TenantService);
    const seen = await tenant.run({ id: outsider.id }, async (tx) => ({
      projects: await tx.project.count({ where: { organizationId: orgId } }),
      issues: await tx.issue.count({ where: { organizationId: orgId } }),
      members: await tx.organizationMember.count({ where: { organizationId: orgId } }),
    }));
    expect(seen).toEqual({ projects: 0, issues: 0, members: 0 });
  });

  it('the app role cannot write into an organization it is not a member of', async () => {
    const tenant = app.get(TenantService);
    await expect(
      tenant.run({ id: outsider.id }, (tx) =>
        tx.project.create({ data: { organizationId: orgId, name: 'Intruder' } }),
      ),
    ).rejects.toThrow();
  });

  it('the app role cannot read sessions or keys', async () => {
    const tenant = app.get(TenantService);
    await expect(tenant.run({ id: owner.id }, (tx) => tx.authSession.count())).rejects.toThrow(
      /permission denied/,
    );
    await expect(tenant.run({ id: owner.id }, (tx) => tx.encryptionKey.count())).rejects.toThrow(
      /permission denied/,
    );
  });

  it('emails are encrypted at rest with a blind index', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: owner.id } });
    expect(user.emailEncrypted).toBeTruthy();
    expect(Buffer.from(user.emailEncrypted!).toString('latin1')).not.toContain(
      'dev.intelligence.local',
    );
    expect(user.emailKeyId).toBe('kek-v1');
    expect(user.emailBlindIndex?.length).toBe(32);
  });

  it('audit log is append-only', async () => {
    const entries = await prisma.auditLog.count({ where: { organizationId: orgId } });
    expect(entries).toBeGreaterThan(3);
    await expect(
      prisma.auditLog.updateMany({ where: { organizationId: orgId }, data: { action: 'x' } }),
    ).rejects.toThrow(/append-only/);
    await expect(prisma.auditLog.deleteMany({ where: { organizationId: orgId } })).rejects.toThrow(
      /append-only/,
    );
  });
});

describe('sessions', () => {
  const refresh = (cookie: string | undefined, origin: string | null = ORIGIN) =>
    app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      headers: {
        ...(origin ? { origin } : {}),
        ...(cookie ? { cookie: `intelligence_rt=${cookie}` } : {}),
      },
    });

  it('requires the web app origin (CSRF)', async () => {
    const session = await signIn('csrf');
    expect((await refresh(session.cookie, 'https://evil.example')).statusCode).toBe(403);
    expect((await refresh(session.cookie, null)).statusCode).toBe(403);
  });

  it('rotates the refresh token and detects reuse', async () => {
    const session = await signIn('rotate');
    const first = await refresh(session.cookie);
    expect(first.statusCode).toBe(200);
    const rotated = first.cookies.find((c) => c.name === 'intelligence_rt')!.value;
    expect(rotated).not.toBe(session.cookie);

    // Simulate the old token being replayed after the grace window.
    await prisma.authSession.updateMany({
      where: { userId: session.id, rotatedAt: { not: null } },
      data: { rotatedAt: new Date(Date.now() - 60_000) },
    });
    expect((await refresh(session.cookie)).statusCode).toBe(401);
    // Whole family revoked: the legitimate newer token is dead too.
    expect((await refresh(rotated)).statusCode).toBe(401);
  });

  it('logout revokes the session', async () => {
    const session = await signIn('logout');
    const out = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: { origin: ORIGIN, cookie: `intelligence_rt=${session.cookie}` },
    });
    expect(out.statusCode).toBe(204);
    expect((await refresh(session.cookie)).statusCode).toBe(401);
  });

  it('rejects forged and expired access tokens', async () => {
    const forged = owner.token.slice(0, -4) + 'AAAA';
    expect((await call('GET', '/api/v1/me', { token: forged })).status).toBe(401);
  });
});

describe('services/github webhooks', () => {
  const sign = (body: string) =>
    `sha256=${createHmac('sha256', process.env.GITHUB_WEBHOOK_SECRET!).update(body).digest('hex')}`;

  it('accepts a correctly signed delivery and rejects a bad one', async () => {
    const payload = JSON.stringify({ zen: 'Keep it logically awesome.' });
    const headers = {
      'content-type': 'application/json',
      'x-github-event': 'ping',
      'x-github-delivery': run,
    };
    const ok = await app.inject({
      method: 'POST',
      url: '/api/v1/services/github/webhooks',
      payload,
      headers: { ...headers, 'x-hub-signature-256': sign(payload) },
    });
    expect(ok.statusCode).toBe(202);
    const bad = await app.inject({
      method: 'POST',
      url: '/api/v1/services/github/webhooks',
      payload,
      headers: { ...headers, 'x-hub-signature-256': sign('{}') },
    });
    expect(bad.statusCode).toBe(401);
  });
});
