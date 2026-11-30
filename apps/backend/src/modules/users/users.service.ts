import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { FieldCryptoService } from '../../common/crypto/field-crypto.service.js';
import { TenantService } from '../../common/database/tenant.service.js';
import type { MeResponse } from './users.schemas.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly tenant: TenantService,
    private readonly crypto: FieldCryptoService,
  ) {}

  me(user: AuthUser): Promise<MeResponse> {
    return this.tenant.run(user, async (tx) => {
      const row = await tx.user.findUnique({
        where: { id: user.id },
        include: {
          memberships: {
            include: { organization: { select: { id: true, slug: true, name: true } } },
            orderBy: { createdAt: 'asc' },
          },
        },
      });
      if (!row) throw new NotFoundException('User not found.');
      return {
        id: row.id,
        username: row.username,
        avatarUrl: row.avatarUrl,
        email: row.emailEncrypted
          ? this.crypto.decrypt(row.emailEncrypted, `users.email:${row.id}`)
          : null,
        organizations: row.memberships.map((m) => ({ ...m.organization, role: m.role })),
        createdAt: row.createdAt.toISOString(),
      };
    });
  }
}
