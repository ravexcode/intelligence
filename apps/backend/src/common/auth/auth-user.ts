/** Identity extracted from a verified Supabase access token. */
export interface AuthUser {
  /** `sub` claim = `auth.users.id` = `profiles.id`. */
  id: string;
  email?: string;
  role: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    user?: AuthUser;
  }
}
