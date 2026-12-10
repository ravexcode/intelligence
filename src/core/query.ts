import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { ApiError, isAbortError } from "@/core/errors";
import type { Page } from "@/core/types";
import { newIdempotencyKey } from "@/shared/idempotency";

/**
 * Generic data hooks over an in-memory cache keyed by string.
 * Keys should start with the org id (e.g. `org:<id>:projects`) so
 * `invalidate(prefix)` can target a domain. Changing org clears everything.
 */

export type QueryStatus = "loading" | "success" | "error";
export type Fetcher<T> = (signal: AbortSignal) => Promise<T>;

export interface QueryState<T> {
  status: QueryStatus;
  data: T | undefined;
  error: ApiError | null;
}

export interface QueryResult<T> extends QueryState<T> {
  /** True while a request for this key is running (also during a background refetch). */
  isFetching: boolean;
  refetch: () => void;
}

// ---------------------------------------------------------------- cache

interface CacheEntry {
  data: unknown;
  updatedAt: number;
}

interface InFlight {
  promise: Promise<unknown>;
  controller: AbortController;
  subscribers: number;
}

type CacheEvent = "invalidate" | "update";
type Listener = (event: CacheEvent) => void;

/**
 * Cached data older than this is shown at once and refreshed in the background
 * when a view mounts, so runs and reviews changed elsewhere do show up.
 */
export const STALE_AFTER_MS = 30_000;

/** Background failures that keep the cached data on screen. Access errors never do. */
const TRANSIENT_CODES: ReadonlySet<string> = new Set(["network_error", "service_unavailable", "rate_limited", "internal_error"]);

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, InFlight>();
const listeners = new Map<string, Set<Listener>>();

function emit(key: string, event: CacheEvent): void {
  listeners.get(key)?.forEach((l) => l(event));
}

/**
 * Runs `fn` after Preact has flushed pending effect cleanups. Preact 11 runs
 * unmount cleanups in its after-paint flush (requestAnimationFrame, or a 35 ms
 * timeout fallback), so a listener can still look active right after its view
 * unmounted. Deferring past that flush lets the cleanup set `active = false`
 * first, and no request leaks from an unmounted view.
 */
function afterEffectsFlush(fn: () => void): void {
  let done = false;
  let raf = 0;
  const go = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    if (raf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf);
    fn();
  };
  const timer = setTimeout(go, 40);
  if (typeof requestAnimationFrame === "function") raf = requestAnimationFrame(() => setTimeout(go, 0));
}

function listen(key: string, l: Listener): () => void {
  let set = listeners.get(key);
  if (!set) listeners.set(key, (set = new Set()));
  set.add(l);
  return () => {
    set.delete(l);
    if (set.size === 0) listeners.delete(key);
  };
}

export function getQueryData<T>(key: string): T | undefined {
  return cache.get(key)?.data as T | undefined;
}

/** Writes data for a key (e.g. insert a created item) and re-renders its subscribers. */
export function setQueryData<T>(key: string, updater: T | ((prev: T | undefined) => T)): void {
  const prev = cache.get(key)?.data as T | undefined;
  const next = typeof updater === "function" ? (updater as (p: T | undefined) => T)(prev) : updater;
  cache.set(key, { data: next, updatedAt: Date.now() });
  emit(key, "update");
}

/** Drops every cached key starting with `prefix` and makes mounted subscribers refetch. */
export function invalidate(prefix: string): void {
  const keys = new Set<string>();
  for (const k of cache.keys()) if (k.startsWith(prefix)) keys.add(k);
  for (const k of listeners.keys()) if (k.startsWith(prefix)) keys.add(k);
  for (const k of keys) {
    cache.delete(k);
    emit(k, "invalidate");
  }
}

/** Aborts everything in flight and empties the cache. Used on logout and org change. */
export function clearCache(): void {
  for (const f of inflight.values()) f.controller.abort();
  inflight.clear();
  cache.clear();
  for (const k of [...listeners.keys()]) emit(k, "invalidate");
}

/** Number of cached keys (diagnostics and tests). */
export function cacheSize(): number {
  return cache.size;
}

/**
 * Starts or joins the request for `key`. Returns the shared promise and a
 * release function: when the last subscriber releases before it settles, the
 * request is aborted.
 */
function acquire<T>(key: string, fetcher: Fetcher<T>): { promise: Promise<T>; release: () => void } {
  let f = inflight.get(key);
  if (!f) {
    const controller = new AbortController();
    const entry: InFlight = { controller, subscribers: 0, promise: Promise.resolve() };
    entry.promise = fetcher(controller.signal).then(
      (data) => {
        if (inflight.get(key) === entry) {
          inflight.delete(key);
          cache.set(key, { data, updatedAt: Date.now() });
        }
        return data;
      },
      (err: unknown) => {
        if (inflight.get(key) === entry) inflight.delete(key);
        throw err;
      },
    );
    // Avoid unhandled rejection noise when every subscriber left.
    entry.promise.catch(() => undefined);
    inflight.set(key, entry);
    f = entry;
  }
  const held = f;
  held.subscribers++;
  let released = false;
  return {
    promise: held.promise as Promise<T>,
    release: () => {
      if (released) return;
      released = true;
      held.subscribers--;
      if (held.subscribers <= 0 && inflight.get(key) === held) {
        inflight.delete(key);
        held.controller.abort();
      }
    },
  };
}

function toApiError(err: unknown): ApiError {
  return err instanceof ApiError ? err : new ApiError({ status: 0, code: "internal_error" });
}

// ---------------------------------------------------------------- useQuery

interface KeyedState<T> extends QueryState<T> {
  key: string | null;
}

function initialState<T>(key: string | null): KeyedState<T> {
  const cached = key === null ? undefined : cache.get(key);
  return cached
    ? { key, status: "success", data: cached.data as T, error: null }
    : { key, status: "loading", data: undefined, error: null };
}

/**
 * Reads `key` with `fetcher`. `key = null` disables the query (stays "loading").
 * Fresh cached data is served without a request; `refetch()` or `invalidate()` forces one.
 * The request is aborted on unmount or key change when no one else uses it.
 */
export function useQuery<T>(key: string | null, fetcher: Fetcher<T>): QueryResult<T> {
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const [state, setState] = useState<KeyedState<T>>(() => initialState<T>(key));
  const [isFetching, setFetching] = useState(false);
  const [tick, setTick] = useState(0);
  const forceRef = useRef(false);

  useEffect(() => {
    if (key === null) {
      setState(initialState<T>(null));
      return;
    }
    let active = true;
    let release: (() => void) | null = null;

    const run = (force: boolean) => {
      release?.();
      release = null;
      const cached = cache.get(key);
      if (cached && !force) {
        setState({ key, status: "success", data: cached.data as T, error: null });
        if (Date.now() - cached.updatedAt < STALE_AFTER_MS) {
          setFetching(false);
          return;
        }
      }
      setState((prev) =>
        prev.key === key && prev.data !== undefined
          ? { ...prev, error: null }
          : { key, status: "loading", data: undefined, error: null },
      );
      setFetching(true);
      const acquired = acquire<T>(key, fetcherRef.current);
      release = acquired.release;
      acquired.promise.then(
        (data) => {
          if (!active) return;
          release = null;
          setState({ key, status: "success", data, error: null });
          setFetching(false);
        },
        (err: unknown) => {
          if (!active || isAbortError(err)) return;
          release = null;
          if (cached && !force && TRANSIENT_CODES.has(toApiError(err).code)) {
            setFetching(false);
            return;
          }
          setState((prev) => ({ key, status: "error", data: prev.key === key ? prev.data : undefined, error: toApiError(err) }));
          setFetching(false);
        },
      );
    };

    const force = forceRef.current;
    forceRef.current = false;
    if (force) cache.delete(key);
    run(force);

    const unlisten = listen(key, (event) => {
      if (!active) return;
      if (event === "update") {
        const c = cache.get(key);
        if (c) setState({ key, status: "success", data: c.data as T, error: null });
      } else {
        afterEffectsFlush(() => {
          if (active) run(true);
        });
      }
    });

    return () => {
      active = false;
      unlisten();
      release?.();
    };
  }, [key, tick]);

  const refetch = useCallback(() => {
    forceRef.current = true;
    setTick((t) => t + 1);
  }, []);

  const view = state.key === key ? state : initialState<T>(key);
  return { status: view.status, data: view.data, error: view.error, isFetching, refetch };
}

// ---------------------------------------------------------------- useMutation

export type MutationStatus = "idle" | "pending" | "success" | "error";

export interface MutationContext {
  idempotencyKey: string;
}

export interface MutationOptions<TResult> {
  onSuccess?: (result: TResult) => void;
  /** Key prefixes invalidated after success. */
  invalidates?: string[];
}

export interface MutationResult<TVars, TResult> {
  status: MutationStatus;
  data: TResult | undefined;
  error: ApiError | null;
  /** Rejects with ApiError. While pending, returns the running promise (double submit is a no-op). */
  mutate: (vars: TVars) => Promise<TResult>;
  /** Re-sends the last failed attempt with the same Idempotency-Key. */
  retry: () => Promise<TResult>;
  reset: () => void;
}

function sameVars(a: unknown, b: unknown): boolean {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

/**
 * Mutation with one Idempotency-Key per user attempt. A failed attempt resent
 * with the same variables reuses its key (the server replays instead of
 * duplicating); new variables, success or `reset()` start a new attempt.
 * Never retries on its own.
 */
export function useMutation<TVars, TResult>(
  fn: (vars: TVars, ctx: MutationContext) => Promise<TResult>,
  options: MutationOptions<TResult> = {},
): MutationResult<TVars, TResult> {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const optsRef = useRef(options);
  optsRef.current = options;
  const mounted = useRef(true);
  const attempt = useRef<{ key: string; vars: TVars } | null>(null);
  const pending = useRef<Promise<TResult> | null>(null);
  const [state, setState] = useState<{ status: MutationStatus; data: TResult | undefined; error: ApiError | null }>({
    status: "idle",
    data: undefined,
    error: null,
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const mutate = useCallback((vars: TVars): Promise<TResult> => {
    if (pending.current) return pending.current;
    if (!attempt.current || !sameVars(attempt.current.vars, vars)) {
      attempt.current = { key: newIdempotencyKey(), vars };
    }
    const key = attempt.current.key;
    setState((s) => ({ status: "pending", data: s.data, error: null }));
    const p = fnRef.current(vars, { idempotencyKey: key }).then(
      (result) => {
        pending.current = null;
        attempt.current = null;
        if (mounted.current) setState({ status: "success", data: result, error: null });
        for (const prefix of optsRef.current.invalidates ?? []) invalidate(prefix);
        optsRef.current.onSuccess?.(result);
        return result;
      },
      (err: unknown) => {
        pending.current = null;
        const apiErr = toApiError(err);
        // idempotency_conflict means the key is burnt: next try gets a fresh one.
        if (apiErr.code === "idempotency_conflict") attempt.current = null;
        if (mounted.current) setState({ status: "error", data: undefined, error: apiErr });
        throw apiErr;
      },
    );
    pending.current = p;
    return p;
  }, []);

  const retry = useCallback((): Promise<TResult> => {
    const a = attempt.current;
    if (!a) return Promise.reject(new ApiError({ status: 0, code: "conflict" }));
    return mutate(a.vars);
  }, [mutate]);

  const reset = useCallback(() => {
    attempt.current = null;
    setState({ status: "idle", data: undefined, error: null });
  }, []);

  return { ...state, mutate, retry, reset };
}

// ---------------------------------------------------------------- usePaginated

export type PageFetcher<T> = (cursor: string | null, signal: AbortSignal) => Promise<Page<T>>;

export interface PaginatedResult<T> {
  status: QueryStatus;
  items: T[];
  error: ApiError | null;
  /** Error of the last "load more", kept apart so loaded items stay visible. */
  loadMoreError: ApiError | null;
  hasMore: boolean;
  loadingMore: boolean;
  /** Items loaded so far. The API has no total. */
  loadedCount: number;
  loadMore: () => void;
  refetch: () => void;
}

/**
 * Keyset pagination. The merged pages live in the cache under `key` as a
 * Page<T>, so `setQueryData(key, ...)` can insert a created item.
 */
export function usePaginated<T>(key: string | null, fetchPage: PageFetcher<T>): PaginatedResult<T> {
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;
  const first = useQuery<Page<T>>(key, (signal) => fetchRef.current(null, signal));
  const [more, setMore] = useState<{ key: string | null; loading: boolean; error: ApiError | null }>({
    key,
    loading: false,
    error: null,
  });
  const moreCtl = useRef<AbortController | null>(null);

  useEffect(() => {
    setMore({ key, loading: false, error: null });
    return () => {
      moreCtl.current?.abort();
      moreCtl.current = null;
    };
  }, [key]);

  const cursor = first.data?.nextCursor ?? null;

  const loadMore = useCallback(() => {
    if (key === null || !cursor || moreCtl.current) return;
    const ctl = new AbortController();
    moreCtl.current = ctl;
    setMore({ key, loading: true, error: null });
    fetchRef.current(cursor, ctl.signal).then(
      (page) => {
        if (ctl.signal.aborted) return;
        moreCtl.current = null;
        setQueryData<Page<T>>(key, (prev) => ({
          items: [...(prev?.items ?? []), ...page.items],
          nextCursor: page.nextCursor,
        }));
        setMore({ key, loading: false, error: null });
      },
      (err: unknown) => {
        if (ctl.signal.aborted || isAbortError(err)) return;
        moreCtl.current = null;
        setMore({ key, loading: false, error: toApiError(err) });
      },
    );
  }, [key, cursor]);

  const items = first.data?.items ?? [];
  const m = more.key === key ? more : { loading: false, error: null };
  return {
    status: first.status,
    items,
    error: first.error,
    loadMoreError: m.error,
    hasMore: cursor !== null,
    loadingMore: m.loading,
    loadedCount: items.length,
    loadMore,
    refetch: first.refetch,
  };
}
