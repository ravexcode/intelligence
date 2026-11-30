import type { OrgRole } from '@intelligence/database';

export interface MeResponse {
  id: string;
  username: string;
  avatarUrl: string | null;
  /** Decrypted server-side for the owner only. Never logged. */
  email: string | null;
  organizations: Array<{ id: string; slug: string; name: string; role: OrgRole }>;
  createdAt: string;
}
