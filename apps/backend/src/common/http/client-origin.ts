import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Origin } from '@intelligence/database';
import type { FastifyRequest } from 'fastify';

const CLIENTS = new Set<Origin>(['web', 'zed', 'mcp', 'agent']);

/**
 * Surface that issued the request (`X-Intelligence-Client: web|zed|mcp|agent`), default `web`.
 * Recorded on issues and audit entries. MCP/agent tokens will pin this server-side (Q3).
 */
export const ClientOrigin = createParamDecorator((_: unknown, ctx: ExecutionContext): Origin => {
  const header = ctx.switchToHttp().getRequest<FastifyRequest>().headers['x-intelligence-client'];
  const value = typeof header === 'string' ? (header.toLowerCase() as Origin) : 'web';
  return CLIENTS.has(value) ? value : 'web';
});
