import { computed, signal, type ReadonlySignal } from "@preact/signals";
import { clearCache } from "@/core/query";
import type { OrgWithRole } from "@/core/types";

/**
 * Active organization. It comes from GET /v1/orgs, whose items carry the
 * caller's org `role` (organizations/schemas.ts OrgWithRoleOut).
 *
 * Switching org clears the whole query cache and calls every registered
 * domain reset, so no data from one org stays visible in another.
 */

const active = signal<OrgWithRole | null>(null);
export const activeOrg: ReadonlySignal<OrgWithRole | null> = computed(() => active.value);
export const activeOrgId: ReadonlySignal<string | null> = computed(() => active.value?.id ?? null);

type OrgChangeCallback = (org: OrgWithRole | null) => void;
const callbacks = new Set<OrgChangeCallback>();

/** Domains register here to reset their signals (filters, drafts, selections). Returns an unsubscribe. */
export function onOrgChange(cb: OrgChangeCallback): () => void {
  callbacks.add(cb);
  return () => callbacks.delete(cb);
}

/**
 * Sets the active org. Same id: only refreshes its data (e.g. role changed),
 * nothing is cleared. Different id or null: clears cache and domain stores first.
 */
export function setActiveOrg(org: OrgWithRole | null): void {
  const prev = active.peek();
  if (prev && org && prev.id === org.id) {
    active.value = org;
    return;
  }
  if (prev === null && org === null) return;
  clearCache();
  for (const cb of [...callbacks]) cb(org);
  active.value = org;
}

/** Test helper. */
export function resetOrgStore(): void {
  active.value = null;
  available.value = [];
  callbacks.clear();
}

// ---------------------------------------------------------------- available orgs

const available = signal<OrgWithRole[]>([]);
/** Orgs of the signed-in user (first page of GET /v1/orgs, up to 100). */
export const availableOrgs: ReadonlySignal<OrgWithRole[]> = computed(() => available.value);

/**
 * Stores the user's orgs and keeps the active one consistent: refreshed when
 * still present (its role may have changed), otherwise the first org or null.
 */
export function setAvailableOrgs(orgs: OrgWithRole[]): void {
  available.value = orgs;
  const current = active.peek();
  const same = current ? orgs.find((o) => o.id === current.id) : undefined;
  setActiveOrg(same ?? orgs[0] ?? null);
}
