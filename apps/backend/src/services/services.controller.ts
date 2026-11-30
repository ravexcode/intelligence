import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { GithubOAuthClient } from './github/github-oauth.client.js';

export interface ServiceDescriptor {
  id: string;
  name: string;
  stage: 'Q1-Q2' | 'Q3' | 'Q4+';
  required: boolean;
  status: 'configured' | 'not_configured' | 'planned';
  capabilities: string[];
}

/** Catalog of connected services (`GET /api/v1/services`). Integrations live ONLY under /services. */
@ApiTags('services')
@ApiBearerAuth()
@Controller('services')
export class ServicesController {
  constructor(private readonly github: GithubOAuthClient) {}

  @Get()
  list(): ServiceDescriptor[] {
    return [
      {
        id: 'github',
        name: 'GitHub',
        stage: 'Q1-Q2',
        required: true,
        status: this.github.configured ? 'configured' : 'not_configured',
        capabilities: ['oauth', 'app-installations', 'webhooks'],
      },
      planned('email', 'Correo transaccional', 'Q1-Q2', true, ['send']),
      planned('storage', 'Storage', 'Q1-Q2', true, ['upload', 'signed-urls']),
      planned('observability', 'Observabilidad', 'Q1-Q2', true, ['traces', 'errors']),
      planned('slack', 'Slack', 'Q3', false, ['notifications']),
      planned('discord', 'Discord', 'Q3', false, ['notifications']),
      planned('stripe', 'Stripe', 'Q3', false, ['billing', 'webhooks']),
    ];
  }
}

function planned(
  id: string,
  name: string,
  stage: ServiceDescriptor['stage'],
  required: boolean,
  capabilities: string[],
): ServiceDescriptor {
  return { id, name, stage, required, status: 'planned', capabilities };
}
