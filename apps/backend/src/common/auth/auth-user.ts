/** Identity extracted from a verified access token. */
export interface AuthUser {
  /** `users.id` (the JWT `sub`). */
  id: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    user?: AuthUser;
  }
}
