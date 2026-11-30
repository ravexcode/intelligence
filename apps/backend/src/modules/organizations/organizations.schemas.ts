import type { OrgPlan, OrgRole } from '@intelligence/database';
import { z } from 'zod';

export const createOrganizationSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/, 'slug: 3-48 chars, a-z 0-9 and inner dashes'),
});
export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;

export const addMemberSchema = z.strictObject({
  username: z.string().trim().min(1).max(39),
  role: z.enum(['developer', 'reviewer', 'viewer']),
});
export type AddMemberInput = z.infer<typeof addMemberSchema>;

export interface OrganizationResponse {
  id: string;
  slug: string;
  name: string;
  plan: OrgPlan;
  role: OrgRole;
  createdAt: string;
}

export interface MemberResponse {
  userId: string;
  username: string;
  avatarUrl: string | null;
  role: OrgRole;
  joinedAt: string;
}
