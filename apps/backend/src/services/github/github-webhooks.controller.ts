import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  Controller,
  Headers,
  HttpCode,
  Logger,
  Post,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { RawBodyRequest } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { Public } from '../../common/auth/decorators.js';
import type { Env } from '../../config/env.js';

/**
 * GitHub webhooks: `POST /api/v1/services/github/webhooks`.
 * Signature (`X-Hub-Signature-256`) is verified over the RAW body with a constant-time compare.
 * Next (Q1/Q2): persist deliveries by `X-GitHub-Delivery` (idempotency) and hand them to the worker.
 */
@ApiExcludeController()
@Public()
@Controller('services/github/webhooks')
export class GithubWebhooksController {
  private readonly logger = new Logger(GithubWebhooksController.name);
  private readonly secret?: string;

  constructor(config: ConfigService<Env, true>) {
    this.secret = config.get('GITHUB_WEBHOOK_SECRET', { infer: true });
  }

  @Post()
  @HttpCode(202)
  receive(
    @Req() request: RawBodyRequest<FastifyRequest>,
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Headers('x-github-event') event: string | undefined,
    @Headers('x-github-delivery') delivery: string | undefined,
  ) {
    if (!this.secret)
      throw new ServiceUnavailableException('GitHub webhooks are not configured yet.');
    if (!request.rawBody || !verifySignature(this.secret, request.rawBody, signature)) {
      throw new UnauthorizedException('Invalid webhook signature.');
    }
    this.logger.log({ event, delivery }, 'GitHub webhook accepted');
    return { received: true };
  }
}

export function verifySignature(secret: string, body: Buffer, header: string | undefined): boolean {
  if (!header?.startsWith('sha256=')) return false;
  const expected = Buffer.from(`sha256=${createHmac('sha256', secret).update(body).digest('hex')}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
