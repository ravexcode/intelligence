import { act, render, screen, waitFor } from "@testing-library/preact";
import { useState } from "preact/hooks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/core/errors";
import {
  clearCache,
  getQueryData,
  invalidate,
  setQueryData,
  useMutation,
  usePaginated,
  useQuery,
  type Fetcher,
  type MutationResult,
  type PaginatedResult,
  type QueryResult,
} from "@/core/query";
import type { Page } from "@/core/types";
import { resetCore, setupEnv } from "./helpers";

beforeEach(() => {
  setupEnv();
  resetCore();
});
afterEach(() => vi.unstubAllEnvs());

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function QueryProbe<T>({ k, fetcher, out }: { k: string | null; fetcher: Fetcher<T>; out: { current?: QueryResult<T> } }) {
  const q = useQuery(k, fetcher);
  out.current = q;
  return <span data-testid="status">{q.status}</span>;
}

describe("useQuery", () => {
  it("loads, succeeds and caches", async () => {
    const fetcher = vi.fn(async () => "data");
    const out: { current?: QueryResult<string> } = {};
    const { unmount } = render(<QueryProbe k="k1" fetcher={fetcher} out={out} />);
    expect(out.current?.status).toBe("loading");
    await waitFor(() => expect(out.current?.status).toBe("success"));
    expect(out.current?.data).toBe("data");
    unmount();
    render(<QueryProbe k="k1" fetcher={fetcher} out={out} />);
    expect(out.current?.status).toBe("success");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("shows stale data at once, refreshes it, and keeps it when the refresh fails", async () => {
    let n = 0;
    const fetcher = vi.fn(async () => {
      n++;
      if (n === 3) throw new ApiError({ status: 0, code: "network_error" });
      return `v${n}`;
    });
    const now = vi.spyOn(Date, "now");
    const out: { current?: QueryResult<string> } = {};
    const mount = () => render(<QueryProbe k="stale" fetcher={fetcher} out={out} />);
    const first = mount();
    await waitFor(() => expect(out.current?.data).toBe("v1"));
    first.unmount();
    const later = (ms: number) => now.mockReturnValue(Date.UTC(2100, 0, 1) + ms);
    later(0);
    const second = mount();
    expect(out.current?.data).toBe("v1");
    await waitFor(() => expect(out.current?.data).toBe("v2"));
    second.unmount();
    later(60_000);
    mount();
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(out.current?.isFetching).toBe(false));
    expect(out.current).toMatchObject({ status: "success", data: "v2" });
    now.mockRestore();
  });

  it("dedupes concurrent requests for the same key", async () => {
    const d = deferred<number>();
    const fetcher = vi.fn(() => d.promise);
    const a: { current?: QueryResult<number> } = {};
    const b: { current?: QueryResult<number> } = {};
    render(
      <>
        <QueryProbe k="same" fetcher={fetcher} out={a} />
        <QueryProbe k="same" fetcher={fetcher} out={b} />
      </>,
    );
    await act(async () => d.resolve(5));
    await waitFor(() => expect(b.current?.data).toBe(5));
    expect(a.current?.data).toBe(5);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("exposes ApiError on failure and refetch recovers", async () => {
    let fail = true;
    const fetcher = vi.fn(async () => {
      if (fail) throw new ApiError({ status: 503, code: "service_unavailable", requestId: "r1" });
      return "ok";
    });
    const out: { current?: QueryResult<string> } = {};
    render(<QueryProbe k="e" fetcher={fetcher} out={out} />);
    await waitFor(() => expect(out.current?.status).toBe("error"));
    expect(out.current?.error).toMatchObject({ code: "service_unavailable", requestId: "r1" });
    fail = false;
    act(() => out.current?.refetch());
    await waitFor(() => expect(out.current?.status).toBe("success"));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("aborts on unmount", async () => {
    let signal: AbortSignal | undefined;
    const fetcher = (s: AbortSignal) => {
      signal = s;
      return new Promise<string>(() => undefined);
    };
    const { unmount } = render(<QueryProbe k="u" fetcher={fetcher} out={{}} />);
    expect(signal?.aborted).toBe(false);
    unmount();
    // Preact 11 runs effect cleanups of unmounted trees asynchronously.
    await waitFor(() => expect(signal?.aborted).toBe(true));
  });

  it("aborts the previous key on key change and does not show its data", async () => {
    const signals: Record<string, AbortSignal> = {};
    const fetcher = (k: string) => (s: AbortSignal) => {
      signals[k] = s;
      return k === "a" ? new Promise<string>(() => undefined) : Promise.resolve(`data-${k}`);
    };
    const out: { current?: QueryResult<string> } = {};
    let setKey!: (k: string) => void;
    function Switcher() {
      const [k, set] = useState("a");
      setKey = set;
      return <QueryProbe k={k} fetcher={fetcher(k)} out={out} />;
    }
    render(<Switcher />);
    act(() => setKey("b"));
    expect(signals.a?.aborted).toBe(true);
    await waitFor(() => expect(out.current?.data).toBe("data-b"));
  });

  it("invalidate(prefix) refetches mounted queries; clearCache empties all", async () => {
    let n = 0;
    const fetcher = vi.fn(async () => ++n);
    const out: { current?: QueryResult<number> } = {};
    render(<QueryProbe k="org:1:issues" fetcher={fetcher} out={out} />);
    await waitFor(() => expect(out.current?.data).toBe(1));
    act(() => invalidate("org:1:"));
    await waitFor(() => expect(out.current?.data).toBe(2));
    setQueryData("org:2:x", 1);
    act(() => clearCache());
    expect(getQueryData("org:2:x")).toBeUndefined();
    await waitFor(() => expect(out.current?.data).toBe(3));
  });

  it("null key stays idle in loading without fetching", () => {
    const fetcher = vi.fn(async () => 1);
    render(<QueryProbe k={null} fetcher={fetcher} out={{}} />);
    expect(screen.getByTestId("status").textContent).toBe("loading");
    expect(fetcher).not.toHaveBeenCalled();
  });
});

function MutationProbe<V, R>({
  fn,
  out,
  invalidates,
}: {
  fn: (v: V, ctx: { idempotencyKey: string }) => Promise<R>;
  out: { current?: MutationResult<V, R> };
  invalidates?: string[];
}) {
  out.current = useMutation(fn, { invalidates });
  return null;
}

describe("useMutation", () => {
  it("reuses the idempotency key when the same attempt is retried", async () => {
    const keys: string[] = [];
    let fail = true;
    const fn = vi.fn(async (_v: { title: string }, ctx: { idempotencyKey: string }) => {
      keys.push(ctx.idempotencyKey);
      if (fail) throw new ApiError({ status: 0, code: "network_error" });
      return "created";
    });
    const out: { current?: MutationResult<{ title: string }, string> } = {};
    render(<MutationProbe fn={fn} out={out} />);
    await act(async () => {
      await out.current!.mutate({ title: "a" }).catch(() => undefined);
    });
    expect(out.current?.status).toBe("error");
    await act(async () => {
      await out.current!.mutate({ title: "a" }).catch(() => undefined);
    });
    fail = false;
    await act(async () => {
      await out.current!.retry();
    });
    expect(keys).toHaveLength(3);
    expect(new Set(keys).size).toBe(1);
    expect(out.current?.status).toBe("success");
    // A new attempt after success gets a new key.
    await act(async () => {
      await out.current!.mutate({ title: "a" });
    });
    expect(keys[3]).not.toBe(keys[0]);
  });

  it("uses a new key when the variables change", async () => {
    const keys: string[] = [];
    const fn = async (_v: { t: string }, ctx: { idempotencyKey: string }) => {
      keys.push(ctx.idempotencyKey);
      throw new ApiError({ status: 503, code: "service_unavailable" });
    };
    const out: { current?: MutationResult<{ t: string }, never> } = {};
    render(<MutationProbe fn={fn} out={out} />);
    await act(async () => {
      await out.current!.mutate({ t: "a" }).catch(() => undefined);
      await out.current!.mutate({ t: "b" }).catch(() => undefined);
    });
    expect(keys[0]).not.toBe(keys[1]);
  });

  it("blocks double submit and never retries by itself", async () => {
    const d = deferred<string>();
    const fn = vi.fn(() => d.promise);
    const out: { current?: MutationResult<number, string> } = {};
    render(<MutationProbe fn={fn} out={out} />);
    let p1!: Promise<string>;
    let p2!: Promise<string>;
    act(() => {
      p1 = out.current!.mutate(1);
      p2 = out.current!.mutate(1);
    });
    expect(p1).toBe(p2);
    expect(out.current?.status).toBe("pending");
    await act(async () => {
      d.reject(new ApiError({ status: 503, code: "service_unavailable" }));
      await p1.catch(() => undefined);
    });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("invalidates prefixes on success", async () => {
    setQueryData("org:1:issues", { items: [], nextCursor: null });
    const out: { current?: MutationResult<number, number> } = {};
    render(<MutationProbe fn={async (v: number) => v} out={out} invalidates={["org:1:issues"]} />);
    await act(async () => {
      await out.current!.mutate(1);
    });
    expect(getQueryData("org:1:issues")).toBeUndefined();
  });
});

describe("usePaginated", () => {
  type Row = { id: string };
  const all: Row[] = Array.from({ length: 5 }, (_, i) => ({ id: `id-${5 - i}` }));
  const fetchPage = vi.fn(async (cursor: string | null): Promise<Page<Row>> => {
    const start = cursor ? all.findIndex((r) => r.id === cursor) + 1 : 0;
    const items = all.slice(start, start + 2);
    const more = start + 2 < all.length;
    return { items, nextCursor: more ? (items[items.length - 1]?.id ?? null) : null };
  });

  function Probe({ out }: { out: { current?: PaginatedResult<Row> } }) {
    out.current = usePaginated("org:1:rows", fetchPage);
    return null;
  }

  it("loads pages with the keyset cursor until there are no more", async () => {
    const out: { current?: PaginatedResult<Row> } = {};
    render(<Probe out={out} />);
    await waitFor(() => expect(out.current?.status).toBe("success"));
    expect(out.current?.loadedCount).toBe(2);
    expect(out.current?.hasMore).toBe(true);
    act(() => out.current!.loadMore());
    await waitFor(() => expect(out.current?.loadedCount).toBe(4));
    expect(fetchPage).toHaveBeenLastCalledWith("id-4", expect.any(AbortSignal));
    act(() => out.current!.loadMore());
    await waitFor(() => expect(out.current?.loadedCount).toBe(5));
    expect(out.current?.hasMore).toBe(false);
    expect(out.current?.items.map((r) => r.id)).toEqual(all.map((r) => r.id));
  });

  it("shows items inserted with setQueryData", async () => {
    const out: { current?: PaginatedResult<Row> } = {};
    render(<Probe out={out} />);
    await waitFor(() => expect(out.current?.status).toBe("success"));
    act(() =>
      setQueryData<Page<Row>>("org:1:rows", (prev) => ({
        items: [{ id: "new" }, ...(prev?.items ?? [])],
        nextCursor: prev?.nextCursor ?? null,
      })),
    );
    expect(out.current?.items[0]?.id).toBe("new");
  });
});
