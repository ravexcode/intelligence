/** Mirror of apps/backend/src/common/http/params.ts (`Page<T>`). */
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export type OrgRole = 'owner' | 'developer' | 'reviewer' | 'viewer';
export type Origin = 'web' | 'zed' | 'mcp' | 'agent' | 'system';

/** Who may do what (mirror of apps/backend/src/common/access/org-access.ts). */
export const CAN = {
  write: (role: OrgRole | undefined) => role === 'owner' || role === 'developer',
  review: (role: OrgRole | undefined) =>
    role === 'owner' || role === 'developer' || role === 'reviewer',
  admin: (role: OrgRole | undefined) => role === 'owner',
};
