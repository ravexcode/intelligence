import {
  activeOrgId,
  apiRequest,
  getQueryData,
  setQueryData,
  useMutation,
  usePaginated,
  DEFAULT_PAGE_SIZE,
  type Page,
  type Service,
  type ServiceWithTest,
} from "@/core";

/**
 * Services data layer. Contract: ../backend/src/services/{router,schemas}.ts.
 * The view is read-only by decision (PREPARATIONS.md): it shows state and
 * scopes and can re-test a connection. It never asks for a credential.
 */

const servicesPath = (orgId: string) => `/orgs/${encodeURIComponent(orgId)}/services`;
export const servicesKey = (orgId: string, projectId: string) => `org:${orgId}:project:${projectId}:services`;

export function useServices(projectId: string) {
  const orgId = activeOrgId.value;
  return usePaginated<Service>(orgId ? servicesKey(orgId, projectId) : null, (cursor, signal) =>
    apiRequest<Page<Service>>("GET", servicesPath(orgId ?? ""), { query: { projectId, limit: DEFAULT_PAGE_SIZE, cursor }, signal }),
  );
}

/** Re-tests the stored connection. Requires `services:manage`. Updates the card in place. */
export function useTestService(projectId: string, serviceId: string) {
  const orgId = activeOrgId.value;
  return useMutation<void, ServiceWithTest>(
    (_vars, ctx) =>
      apiRequest<ServiceWithTest>("POST", `${servicesPath(orgId ?? "")}/${encodeURIComponent(serviceId)}/test`, {
        body: {},
        idempotencyKey: ctx.idempotencyKey,
      }),
    {
      onSuccess: ({ test: _test, ...service }) => {
        if (!orgId) return;
        const key = servicesKey(orgId, projectId);
        if (!getQueryData<Page<Service>>(key)) return;
        setQueryData<Page<Service>>(key, (prev) => ({
          items: (prev?.items ?? []).map((s) => (s.id === service.id ? service : s)),
          nextCursor: prev?.nextCursor ?? null,
        }));
      },
    },
  );
}
