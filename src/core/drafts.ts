import { signal } from "@preact/signals";
import { onOrgChange } from "@/core/org";

/**
 * Form drafts that survive an expired session.
 *
 * Drafts live in memory. Signing in again is a full page navigation to GitHub,
 * which wipes memory, so `stashDrafts` writes them to sessionStorage for that
 * single round trip and `takeStashedDrafts` removes them on return. They are
 * restored only for the same user and organization. Never register anything
 * that holds a token or a service credential.
 */

const KEY = "intelligence.drafts";

type DraftMap = Record<string, unknown>;

interface Stash {
  userId: string;
  orgId: string;
  drafts: Record<string, DraftMap>;
}

export interface DraftStore<T> {
  /** Reactive in components. */
  get: (id: string) => T;
  /** Non-reactive read, for event handlers. */
  peek: (id: string) => T;
  save: (id: string, draft: T) => void;
  clear: (id: string) => void;
  reset: () => void;
}

interface Registered {
  read: () => DraftMap;
  write: (drafts: DraftMap) => void;
}

const stores = new Map<string, Registered>();
/** Restored drafts of domains whose chunk has not loaded yet. */
let restored: Record<string, DraftMap> = {};

/** Lets an existing store take part in the round trip. Applies restored drafts at once. */
export function registerDrafts(name: string, store: Registered): void {
  stores.set(name, store);
  const waiting = restored[name];
  if (waiting) {
    delete restored[name];
    store.write(waiting);
  }
}

/** Drafts by id (project, issue, review...), cleared when the organization changes. */
export function createDraftStore<T>(name: string, empty: T): DraftStore<T> {
  const drafts = signal<Record<string, T>>({});
  const reset = () => {
    drafts.value = {};
  };
  onOrgChange(reset);
  registerDrafts(name, {
    read: () => drafts.peek() as DraftMap,
    write: (d) => {
      drafts.value = d as Record<string, T>;
    },
  });
  return {
    get: (id) => drafts.value[id] ?? empty,
    peek: (id) => drafts.peek()[id] ?? empty,
    save: (id, draft) => {
      drafts.value = { ...drafts.peek(), [id]: draft };
    },
    clear: (id) => {
      const { [id]: _done, ...rest } = drafts.peek();
      drafts.value = rest;
    },
    reset,
  };
}

/** Called right before leaving for GitHub after the session expired. */
export function stashDrafts(userId: string, orgId: string): void {
  const drafts: Record<string, DraftMap> = {};
  for (const [name, store] of stores) {
    const value = store.read();
    if (Object.keys(value).length > 0) drafts[name] = value;
  }
  clearStashedDrafts();
  if (Object.keys(drafts).length === 0) return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ userId, orgId, drafts } satisfies Stash));
  } catch {
    // Storage blocked or full: the drafts are lost, the login still works.
  }
}

export function clearStashedDrafts(): void {
  restored = {};
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Storage blocked: nothing was written either.
  }
}

/** Reads and removes the stash. Null when absent, malformed or from another user. */
export function takeStashedDrafts(userId: string): Pick<Stash, "orgId" | "drafts"> | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    clearStashedDrafts();
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Stash>;
    if (v.userId !== userId || typeof v.orgId !== "string" || !v.drafts || typeof v.drafts !== "object") return null;
    return { orgId: v.orgId, drafts: v.drafts };
  } catch {
    return null;
  }
}

/** Hands restored drafts to their stores; the rest wait for their domain to load. */
export function restoreDrafts(drafts: Record<string, DraftMap>): void {
  restored = { ...drafts };
  for (const [name, store] of stores) {
    const value = restored[name];
    if (value) {
      delete restored[name];
      store.write(value);
    }
  }
}

// A change of organization also drops drafts still waiting for their domain.
onOrgChange(() => {
  restored = {};
});
