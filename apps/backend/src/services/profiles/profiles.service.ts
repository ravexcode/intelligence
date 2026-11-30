import { Injectable } from '@nestjs/common';
import type { Profile } from '@intelligence/database';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { ProfileResponse, UpdateProfile } from './profiles.schemas.js';

@Injectable()
export class ProfilesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Returns the caller's profile, creating it on first sign-in. */
  async me(user: AuthUser): Promise<ProfileResponse> {
    const profile = await this.prisma.profile.upsert({
      where: { id: user.id },
      update: {},
      create: { id: user.id },
    });
    return toResponse(profile, user);
  }

  async update(user: AuthUser, input: UpdateProfile): Promise<ProfileResponse> {
    const profile = await this.prisma.profile.upsert({
      where: { id: user.id },
      update: input.displayName !== undefined ? { displayName: input.displayName } : {},
      create: { id: user.id, displayName: input.displayName ?? null },
    });
    return toResponse(profile, user);
  }
}

function toResponse(profile: Profile, user: AuthUser): ProfileResponse {
  return {
    id: profile.id,
    email: user.email ?? null,
    displayName: profile.displayName,
    avatarPath: profile.avatarPath,
    createdAt: profile.createdAt.toISOString(),
  };
}
