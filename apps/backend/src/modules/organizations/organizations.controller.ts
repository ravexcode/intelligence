import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import type { Origin } from '@intelligence/database';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser } from '../../common/auth/decorators.js';
import { ClientOrigin } from '../../common/http/client-origin.js';
import { uuidParam } from '../../common/http/params.js';
import {
  addMemberSchema,
  createOrganizationSchema,
  type AddMemberInput,
  type CreateOrganizationInput,
} from './organizations.schemas.js';
import { OrganizationsService } from './organizations.service.js';

@ApiTags('organizations')
@ApiBearerAuth()
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.organizations.list(user);
  }

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createOrganizationSchema }) body: CreateOrganizationInput,
    @ClientOrigin() origin: Origin,
  ) {
    return this.organizations.create(user, body, origin);
  }

  @Get(':orgId')
  get(@CurrentUser() user: AuthUser, @Param('orgId', { schema: uuidParam }) orgId: string) {
    return this.organizations.get(user, orgId);
  }

  @Get(':orgId/members')
  members(@CurrentUser() user: AuthUser, @Param('orgId', { schema: uuidParam }) orgId: string) {
    return this.organizations.members(user, orgId);
  }

  @Post(':orgId/members')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  addMember(
    @CurrentUser() user: AuthUser,
    @Param('orgId', { schema: uuidParam }) orgId: string,
    @Body({ schema: addMemberSchema }) body: AddMemberInput,
    @ClientOrigin() origin: Origin,
  ) {
    return this.organizations.addMember(user, orgId, body, origin);
  }
}
