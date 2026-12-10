import {
  apiRequest,
  availableOrgs,
  setActiveOrg,
  setAvailableOrgs,
  useMutation,
  useQuery,
  type ConnectRepoBody,
  type CreateOrgBody,
  type CreateProjectBody,
  type Org,
  type OrgWithRole,
  type Page,
  type Project,
  type Repo,
} from "@/core";

/**
 * Data hooks of the onboarding domain. Endpoints (../backend/src):
 * - POST /v1/orgs                                   organizations/router.ts (201 Org)
 * - GET  /v1/orgs/:orgId/projects?limit=1           projects/router.ts
 * - POST /v1/orgs/:orgId/projects                   projects/router.ts (201 Project)
 * - POST /v1/orgs/:orgId/projects/:projectId/repos  repos/router.ts (201 Repo)
 *
 * Query keys are org-prefixed so `invalidate("org:<id>:projects")` refreshes
 * the projects domain lists too.
 */

export const onboardingKeys = {
  /** All project keys of an org (prefix used by the projects domain as well). */
  projects: (orgId: string) => `org:${orgId}:projects`,
  /** First page with limit=1: only answers "does this org have projects?". */
  projectsProbe: (orgId: string) => `org:${orgId}:projects:onboarding-probe`,
  repos: (orgId: string) => `org:${orgId}:repos`,
};

const orgPath = (orgId: string) => `/orgs/${encodeURIComponent(orgId)}`;

/** Whether the org already has at least one project. */
export function useHasProjects(orgId: string | null) {
  return useQuery<boolean>(orgId ? onboardingKeys.projectsProbe(orgId) : null, async (signal) => {
    const page = await apiRequest<Page<Project>>("GET", `${orgPath(orgId as string)}/projects`, {
      query: { limit: 1 },
      signal,
    });
    return page.items.length > 0;
  });
}

/**
 * Creates an organization. The backend makes the creator its owner
 * (organizations/service.ts), so the new org joins the switcher with role
 * "owner" and becomes the active org.
 */
export function useCreateOrg() {
  return useMutation<CreateOrgBody, OrgWithRole>(
    async (body, { idempotencyKey }) => {
      const org = await apiRequest<Org>("POST", "/orgs", { body, idempotencyKey });
      return { ...org, role: "owner" };
    },
    {
      onSuccess: (org) => {
        const others = availableOrgs.peek().filter((o) => o.id !== org.id);
        setAvailableOrgs([...others, org]);
        setActiveOrg(org);
      },
    },
  );
}

export function useCreateProject(orgId: string | null) {
  return useMutation<CreateProjectBody, Project>(
    (body, { idempotencyKey }) =>
      apiRequest<Project>("POST", `${orgPath(orgId as string)}/projects`, { body, idempotencyKey }),
    { invalidates: orgId ? [onboardingKeys.projects(orgId)] : [] },
  );
}

export function useConnectRepo(orgId: string | null, projectId: string | null) {
  return useMutation<ConnectRepoBody, Repo>(
    (body, { idempotencyKey }) =>
      apiRequest<Repo>(
        "POST",
        `${orgPath(orgId as string)}/projects/${encodeURIComponent(projectId as string)}/repos`,
        { body, idempotencyKey },
      ),
    { invalidates: orgId ? [onboardingKeys.projects(orgId), onboardingKeys.repos(orgId)] : [] },
  );
}
