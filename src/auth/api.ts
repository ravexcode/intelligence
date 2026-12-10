import { activeOrg, apiRequest, can, isAbortError, type Page, type Project } from "@/core";

/**
 * Data layer of the auth domain. Session calls (login, completeCallback,
 * logout) live in core/auth.tsx; this module only decides where a freshly
 * signed-in user lands.
 */

/** GitHub OAuth scopes the API requests (../backend/src/auth/github-oauth.ts, `scope` param). */
export const GITHUB_SCOPES = [
  {
    scope: "read:user",
    reason: "Leer tu perfil de GitHub (usuario y nombre) para crear y reconocer tu cuenta en Intelligence.",
  },
  {
    scope: "user:email",
    reason: "Leer las direcciones de correo de tu cuenta de GitHub, incluidas las privadas, para asociar un correo a tu cuenta.",
  },
] as const;

export const ONBOARDING_PATH = "/onboarding";

/**
 * Where to go after the callback. Users without an org, or whose active org
 * has no projects and who may create one, go to onboarding. Otherwise
 * `resolved` (the stored return path). If the projects check fails, the
 * user is not blocked: they go to `resolved` and that view shows its own state.
 */
export async function landingAfterLogin(resolved: string, signal?: AbortSignal): Promise<string> {
  const org = activeOrg.peek();
  if (!org) return ONBOARDING_PATH;
  if (!can(org.role, "project:create")) return resolved;
  try {
    const page = await apiRequest<Page<Project>>("GET", `/orgs/${encodeURIComponent(org.id)}/projects`, {
      query: { limit: 1 },
      signal,
    });
    return page.items.length === 0 ? ONBOARDING_PATH : resolved;
  } catch (err) {
    if (isAbortError(err)) throw err;
    return resolved;
  }
}
