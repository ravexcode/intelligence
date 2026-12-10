import { render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sessionStatus } from "@/core/session-store";
import { toasts } from "@/design-system";
import { IssuesView } from "@/issues/IssuesView";
import { getDraft } from "@/issues/store";
import { fakeFetch, type Call } from "../../unit/core/helpers";
import {
  BASE,
  MATE,
  PROJECT,
  REPO_A,
  REPO_B,
  apiError,
  description,
  isIssueList,
  issue,
  json,
  setup,
  sideData,
  teardown,
} from "./helpers";

afterEach(teardown);

function listRoute(handler: (call: Call) => Response | Promise<Response>) {
  return (call: Call) => sideData(call) ?? (isIssueList(call) ? handler(call) : undefined);
}

function view() {
  return render(<IssuesView id={PROJECT} />);
}

describe("IssuesView states", () => {
  beforeEach(() => setup());

  it("loading: shows a busy skeleton and the h1", () => {
    fakeFetch([], listRoute(() => new Promise<Response>(() => undefined)));
    view();
    expect((screen.getByRole("heading", { level: 1, name: "Issues" })).getAttribute("tabindex")).toBe("-1");
    expect(screen.getByText("Cargando issues…").closest("[aria-busy]")?.getAttribute("aria-busy")).toBe("true");
    expect(document.title).toBe("Issues · Intelligence");
  });

  it("empty: explains and offers to create", async () => {
    fakeFetch([], listRoute(() => json(200, { items: [], nextCursor: null })));
    view();
    expect(await screen.findByText("Aún no hay issues")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Crear issue" }).length).toBeGreaterThan(0);
  });

  it("error: own message, request id and retry; never the server text", async () => {
    let calls = 0;
    fakeFetch(
      [],
      listRoute(() => (++calls === 1 ? apiError(500, "internal_error", { requestId: "req-ficticio-1" }) : json(200, { items: [issue()], nextCursor: null }))),
    );
    view();
    expect(await screen.findByText("No pudimos cargar los issues de este proyecto")).toBeTruthy();
    expect(screen.getByText("req-ficticio-1")).toBeTruthy();
    expect(screen.queryByText(/internal server text/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("table")).toBeTruthy();
  });

  it("403: explains the role needed without data", async () => {
    fakeFetch([], listRoute(() => apiError(403, "forbidden")));
    view();
    expect(await screen.findByText("Sin permiso")).toBeTruthy();
    expect(screen.getByText(/Necesitas rol Viewer o superior/)).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("401: session expires and the view says so", async () => {
    fakeFetch([], (call) => {
      if (call.url.endsWith("/auth/refresh")) return apiError(401, "unauthenticated");
      return listRoute(() => apiError(401, "unauthenticated"))(call);
    });
    view();
    expect(await screen.findByText("Sesión terminada")).toBeTruthy();
    expect(sessionStatus.value).toBe("expired");
  });

  it("success: rows with status, origin chip, repo, assignee and mono id", async () => {
    const a = issue({ title: "Arreglar pago ficticio", origin: "zed", assigneeUserId: MATE });
    const b = issue({ title: "Mejorar listado", status: "in_review", repoId: null, origin: "mcp" });
    fakeFetch([], listRoute(() => json(200, { items: [a, b], nextCursor: null })));
    view();
    const table = await screen.findByRole("table");
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(3);
    const first = within(rows[1] as HTMLElement);
    expect((first.getByRole("link", { name: "Arreglar pago ficticio" })).getAttribute("href")).toBe(`/projects/${PROJECT}/issues/${a.id}`);
    expect(first.getByText("Zed")).toBeTruthy();
    expect(first.getByText("Abierto")).toBeTruthy();
    await waitFor(() => expect(first.getByText("acme-ficticia/web")).toBeTruthy());
    expect(first.getByText("revisora-ficticia")).toBeTruthy();
    expect((first.getByText(a.id.slice(0, 8))).classList.contains("iss-id")).toBe(true);
    expect(within(rows[2] as HTMLElement).getByText("MCP")).toBeTruthy();
    expect(within(rows[2] as HTMLElement).getByText("En revisión")).toBeTruthy();
    expect(screen.getByText(/2 cargados/)).toBeTruthy();
  });

  it("rows are keyboard navigable: arrows move focus", async () => {
    fakeFetch([], listRoute(() => json(200, { items: [issue(), issue()], nextCursor: null })));
    view();
    const rows = within(await screen.findByRole("table")).getAllByRole("row").slice(1);
    (rows[0] as HTMLElement).focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(rows[1]);
  });

  it("load more appends the next page", async () => {
    const first = [issue({ title: "Primero" })];
    const second = [issue({ title: "Segundo" })];
    fakeFetch(
      [],
      listRoute((call) =>
        new URL(call.url).searchParams.get("cursor")
          ? json(200, { items: second, nextCursor: null })
          : json(200, { items: first, nextCursor: first[0]?.id ?? null }),
      ),
    );
    view();
    expect(await screen.findByText(/1 cargados · hay más/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Cargar más" }));
    expect(await screen.findByRole("link", { name: "Segundo" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cargar más" })).toBeNull();
    expect(screen.getByText(/2 cargados/)).toBeTruthy();
  });

  it("virtualizes from 200 visible rows", async () => {
    const many = Array.from({ length: 250 }, () => issue());
    fakeFetch([], listRoute(() => json(200, { items: many, nextCursor: null })));
    view();
    const list = await screen.findByRole("list", { name: "Issues" });
    expect(within(list).getAllByRole("listitem").length).toBeLessThan(40);
    expect(screen.queryByRole("table")).toBeNull();
  });
});

describe("IssuesView filters in the URL", () => {
  beforeEach(() => setup());

  it("status goes to the server and the URL; repo, assignee and search filter loaded items", async () => {
    const a = issue({ title: "Uno web", repoId: REPO_A });
    const b = issue({ title: "Dos api", repoId: REPO_B, assigneeUserId: MATE });
    const { calls } = fakeFetch([], listRoute(() => json(200, { items: [a, b], nextCursor: null })));
    view();
    await screen.findByRole("table");
    await waitFor(() => expect(screen.getByRole("option", { name: "acme-ficticia/api" })).toBeTruthy());

    await userEvent.selectOptions(screen.getByLabelText("Estado"), "open");
    expect(location.search).toBe("?status=open");
    await waitFor(() => expect(calls.some((c) => isIssueList(c) && new URL(c.url).searchParams.get("status") === "open")).toBe(true));

    await screen.findByRole("table");
    await userEvent.selectOptions(screen.getByLabelText("Repositorio"), REPO_B);
    expect(new URLSearchParams(location.search).get("repo")).toBe(REPO_B);
    expect(await screen.findByText(/1 de 2 cargados/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Uno web" })).toBeNull();

    await userEvent.selectOptions(screen.getByLabelText("Responsable"), MATE);
    expect(new URLSearchParams(location.search).get("assignee")).toBe(MATE);

    await userEvent.type(screen.getByLabelText("Buscar"), "dos");
    expect(new URLSearchParams(location.search).get("q")).toBe("dos");
    expect(screen.getByRole("link", { name: "Dos api" })).toBeTruthy();

    await userEvent.click(screen.getAllByRole("button", { name: "Quitar filtros" })[0] as HTMLElement);
    expect(location.search).toBe("");
  });

  it("a shared URL restores its filters", async () => {
    setup("owner", `/projects/${PROJECT}/issues?status=in_review&q=api`);
    const { calls } = fakeFetch(
      [],
      listRoute(() => json(200, { items: [issue({ title: "Dos api", status: "in_review" }), issue({ title: "Otro", status: "in_review" })], nextCursor: null })),
    );
    view();
    expect(await screen.findByRole("link", { name: "Dos api" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Otro" })).toBeNull();
    expect((screen.getByLabelText("Estado") as HTMLInputElement).value).toBe("in_review");
    expect((screen.getByLabelText("Buscar") as HTMLInputElement).value).toBe("api");
    expect(new URL(calls.find(isIssueList)?.url ?? "").searchParams.get("status")).toBe("in_review");
  });

  it("filters with no match show an empty state with a way out", async () => {
    setup("owner", `/projects/${PROJECT}/issues?q=zzz`);
    fakeFetch([], listRoute(() => json(200, { items: [issue()], nextCursor: null })));
    view();
    expect(await screen.findByText("Ningún issue coincide con estos filtros.")).toBeTruthy();
  });
});

describe("Create issue", () => {
  function createRoute(onPost: (call: Call) => Response) {
    let items = [issue({ title: "Existente" })];
    return (call: Call) => {
      const side = sideData(call);
      if (side) return side;
      if (isIssueList(call)) return json(200, { items, nextCursor: null });
      if (call.method === "POST" && call.url === `${BASE}/issues`) {
        const res = onPost(call);
        if (res.status === 201) {
          void res
            .clone()
            .json()
            .then((created) => (items = [created, ...items]));
        }
        return res;
      }
      return undefined;
    };
  }

  it("viewer: button disabled with the reason", async () => {
    setup("viewer");
    fakeFetch([], listRoute(() => json(200, { items: [issue()], nextCursor: null })));
    view();
    const btn = screen.getByRole("button", { name: "Crear issue" });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    expect(description(btn)).toBe("Crear issues requiere rol Developer o superior.");
  });

  it("success: new issue on top of the list without refetching it, toast and Idempotency-Key", async () => {
    setup();
    const created = issue({ title: "Nuevo issue ficticio", repoId: REPO_B });
    const { calls } = fakeFetch([], createRoute(() => json(201, created)));
    view();
    await screen.findByRole("link", { name: "Existente" });
    const listCalls = calls.filter(isIssueList).length;

    await userEvent.click(screen.getByRole("button", { name: "Crear issue" }));
    expect(location.search).toBe("?crear=1");
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/Título/), "  Nuevo issue ficticio  ");
    await waitFor(() => expect(within(dialog).getByRole("option", { name: "acme-ficticia/api" })).toBeTruthy());
    await userEvent.selectOptions(within(dialog).getByLabelText("Repositorio"), REPO_B);
    await userEvent.click(within(dialog).getByRole("button", { name: "Crear issue" }));

    const rows = await waitFor(() => {
      const r = within(screen.getByRole("table")).getAllByRole("row");
      expect(r).toHaveLength(3);
      return r;
    });
    expect(within(rows[1] as HTMLElement).getByRole("link", { name: "Nuevo issue ficticio" })).toBeTruthy();
    expect(calls.filter(isIssueList).length).toBe(listCalls);
    const post = calls.find((c) => c.method === "POST");
    expect(post?.body).toEqual({ title: "Nuevo issue ficticio", repoId: REPO_B });
    expect(post?.headers.get("Idempotency-Key")).toBeTruthy();
    expect(toasts.value.map((t) => t.message)).toContain("Issue creado.");
    expect(location.search).toBe("");
    expect(getDraft(PROJECT).title).toBe("");
  });

  it("client validation: empty title marks the field and focuses it; nothing is sent", async () => {
    setup("owner", `/projects/${PROJECT}/issues?crear=1`);
    const { calls } = fakeFetch([], createRoute(() => json(500, {})));
    view();
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Crear issue" }));
    const title = within(dialog).getByLabelText(/Título/);
    expect((title).getAttribute("aria-invalid")).toBe("true");
    expect(description(title)).toBe("Escribe un título.");
    await waitFor(() => expect(document.activeElement).toBe(title));
    expect((within(dialog).getByRole("alert")).textContent).toContain("Revisa los campos marcados.");
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("API validation errors map to the exact field and keep what was typed", async () => {
    setup("owner", `/projects/${PROJECT}/issues?crear=1`);
    fakeFetch(
      [],
      createRoute(() =>
        apiError(400, "validation_failed", {
          details: [{ path: "body.assigneeUserId", issue: "must be a member of the organization" }],
        }),
      ),
    );
    view();
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/Título/), "Título ficticio");
    await userEvent.type(within(dialog).getByLabelText(/Descripción/), "Cuerpo ficticio");
    await waitFor(() => expect(within(dialog).getByRole("option", { name: "revisora-ficticia" })).toBeTruthy());
    await userEvent.selectOptions(within(dialog).getByLabelText("Responsable"), MATE);
    await userEvent.click(within(dialog).getByRole("button", { name: "Crear issue" }));

    const assignee = within(dialog).getByLabelText("Responsable");
    await waitFor(() => expect((assignee).getAttribute("aria-invalid")).toBe("true"));
    expect(description(assignee)).toMatch(/El responsable debe ser miembro de la organización./);
    expect((within(dialog).getByLabelText(/Título/)).hasAttribute("aria-invalid")).toBe(false);
    expect((within(dialog).getByLabelText(/Título/) as HTMLInputElement).value).toBe("Título ficticio");
    expect((within(dialog).getByLabelText(/Descripción/) as HTMLInputElement).value).toBe("Cuerpo ficticio");
    expect(screen.queryByText(/must be a member/)).toBeNull();
  });

  it("403 on create: message in the form, view and draft intact", async () => {
    setup("owner", `/projects/${PROJECT}/issues?crear=1`);
    fakeFetch([], createRoute(() => apiError(403, "forbidden")));
    view();
    await screen.findByRole("link", { name: "Existente" });
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/Título/), "Sin permiso ficticio");
    await userEvent.click(within(dialog).getByRole("button", { name: "Crear issue" }));
    expect((await within(dialog).findByRole("alert")).textContent).toMatch(/Tu rol no permite crear issues en este proyecto. Necesitas rol Developer/);
    expect((within(dialog).getByLabelText(/Título/) as HTMLInputElement).value).toBe("Sin permiso ficticio");
    expect(screen.getByRole("link", { name: "Existente" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Issues" })).toBeTruthy();
  });

  it("double submit sends one request", async () => {
    setup("owner", `/projects/${PROJECT}/issues?crear=1`);
    let resolve!: (r: Response) => void;
    const { calls } = fakeFetch([], createRoute(() => json(201, issue())));
    // Override POST with a pending promise.
    const route = createRoute(() => json(201, issue()));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const call = { url, method: init?.method ?? "GET", headers: new Headers(init?.headers), body: undefined, signal: undefined };
        calls.push(call);
        if (call.method === "POST") return new Promise<Response>((r) => (resolve = r));
        return route(call) ?? json(404, {});
      }),
    );
    view();
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/Título/), "Una vez");
    const submit = within(dialog).getByRole("button", { name: "Crear issue" });
    await userEvent.click(submit);
    await userEvent.click(submit);
    expect((submit).getAttribute("aria-busy")).toBe("true");
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);
    resolve(json(201, issue({ title: "Una vez" })));
    await waitFor(() => expect(location.search).toBe(""));
  });

  it("401 on create keeps the draft in memory for after re-entering", async () => {
    setup("owner", `/projects/${PROJECT}/issues?crear=1`);
    fakeFetch([], (call) => {
      if (call.url.endsWith("/auth/refresh")) return apiError(401, "unauthenticated");
      return createRoute(() => apiError(401, "unauthenticated"))(call);
    });
    view();
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/Título/), "Borrador ficticio");
    await userEvent.click(within(dialog).getByRole("button", { name: "Crear issue" }));
    await waitFor(() => expect(sessionStatus.value).toBe("expired"));
    expect(getDraft(PROJECT).title).toBe("Borrador ficticio");
  });
});
