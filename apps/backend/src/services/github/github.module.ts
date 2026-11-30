import { Module } from '@nestjs/common';
import { GithubOAuthClient } from './github-oauth.client.js';
import { GithubWebhooksController } from './github-webhooks.controller.js';

/**
 * Integration: GitHub (OAuth sign-in, GitHub App installations, signed webhooks).
 * Same contract as every service: minimal scopes, connection test, health, signed webhooks,
 * credentials encrypted with their own DEK (App installation tokens, Q1/Q2).
 */
@Module({
  controllers: [GithubWebhooksController],
  providers: [GithubOAuthClient],
  exports: [GithubOAuthClient],
})
export class GithubModule {}
