import { useCallback, useEffect, useState } from "preact/hooks";
import { getCurrentUrl, route } from "preact-router";

export type QueryParams = Record<string, string>;
export type QueryPatch = Record<string, string | number | boolean | null | undefined>;

function currentUrl(): string {
  return getCurrentUrl() || `${location.pathname}${location.search}`;
}

export function parseQuery(url: string): QueryParams {
  const i = url.indexOf("?");
  const out: QueryParams = {};
  if (i < 0) return out;
  new URLSearchParams(url.slice(i + 1).split("#")[0]).forEach((v, k) => {
    out[k] = v;
  });
  return out;
}

/** Applies a patch to a URL's query string. null/undefined/"" remove the key. */
export function withQuery(url: string, patch: QueryPatch): string {
  const [pathPart = "", rest = ""] = url.split("?");
  const params = new URLSearchParams(rest.split("#")[0]);
  for (const [k, v] of Object.entries(patch)) {
    if (v === null || v === undefined || v === "") params.delete(k);
    else params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${pathPart}?${qs}` : pathPart;
}

const listeners = new Set<() => void>();

/**
 * Filters and search in the URL query string, so a filtered view can be shared.
 * Writes replace the history entry by default (typing in a filter should not
 * flood the back button); pass `{ replace: false }` to push.
 */
export function useQueryParams(): [QueryParams, (patch: QueryPatch, opts?: { replace?: boolean }) => void] {
  const [url, setUrl] = useState(currentUrl);

  useEffect(() => {
    const sync = () => setUrl(currentUrl());
    listeners.add(sync);
    addEventListener("popstate", sync);
    return () => {
      listeners.delete(sync);
      removeEventListener("popstate", sync);
    };
  }, []);

  const set = useCallback((patch: QueryPatch, opts: { replace?: boolean } = {}) => {
    const next = withQuery(currentUrl(), patch);
    const replace = opts.replace ?? true;
    if (!route(next, replace)) history[replace ? "replaceState" : "pushState"](null, "", next);
    listeners.forEach((l) => l());
  }, []);

  return [parseQuery(url), set];
}
