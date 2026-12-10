import { render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { sessionStatus } from "@/core/session-store";
import { toasts } from "@/design-system";
import { IssueView } from "@/issues/IssueView";
import { fakeFetch, type Call } from "../../unit/core/helpers";
import { BASE, MATE, PROJECT, REPO_B, apiError, issue, json, review, setup, sideData, teardown } from "./helpers";

afterEach(teardown);

const ISSUE = issue({
  title: "Fallo ficticio en el pago",
  body: '<script>alert("x")</script>\nSegunda línea',
  repoId: REPO_B,
  assigneeUserId: MATE,
  origin: "agent",
  providerIssueNumber: 42,
  syncStatus: "synced",
});
const URL_ISSUE = `${BASE}/issues/${ISSUE.id}`;

function routes(opts: {
  issue?: () => Response | Promise<Response>;
  reviews?: () => Response;
  post?: (call: Call) => Response;
}) {
  return (call: Call) => {
    const side = sideData(call);
    if (side) return side;
    const path = new URL(call.url).pathname;
    if (call.method === "GET" && path === new URL(URL_ISSUE).pathname) return (opts.issue ?? (() => json(200, ISSUE)))();
    if (call.method === "GET" && path === new URL(`${URL_ISSUE}/reviews`).pathname)
      return (opts.reviews ?? (() => json(200, { items: [], nextCursor: null })))();
    if (call.method === "POST" && opts.post) return opts.post(call);
    return undefined;
  };
}

function view() {
  return render(<IssueView id={PROJECT} issueId={ISSUE.id} />);
}

describe("IssueView states", () => {
  it("loading: busy skeleton with an h1", () => {
    setup();
    fakeFetch([], routes({ issue: () => new Promise<Response>(() => undefined) }));
    view();
    const h1 = screen.getByRole("heading", { level: 1, name: "Issue" });
    expect(h1.getAttribute("tabindex")).toBe("-1");
    expect(screen.getByText("Cargando issue…").closest("[aria-busy]")?.getAttribute("aria-busy")).toBe("true");
  });

  it("404: not found with a way back", async () => {
    setup();
    fakeFetch([], routes({ issue: () => apiError(404, "not_found") }));
    view();
    expect(await screen.findByRole("heading", { level: 1, name: "Issue no encontrado" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Volver a issues" }).getAttribute("href")).toBe(`/projects/${PROJECT}/issues`);
  });

  it("error: own message and retry", async () => {
    setup();
    let n = 0;
    fakeFetch([], routes({ issue: () => (++n === 1 ? apiError(500, "internal_error", { requestId: "req-ficticio-2" }) : json(200, ISSUE)) }));
    view();
    expect(await screen.findByText("No pudimos cargar este issue")).toBeTruthy();
    expect(screen.getByText("req-ficticio-2")).toBeTruthy();
    expect(screen.queryByText(/internal server text/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("heading", { level: 1, name: ISSUE.title })).toBeTruthy();
  });

  it("403: explains the role needed", async () => {
    setup();
    fakeFetch([], routes({ issue: () => apiError(403, "forbidden") }));
    view();
    expect(await screen.findByText("Sin permiso")).toBeTruthy();
    expect(screen.getByText(/Necesitas rol Viewer o superior/)).toBeTruthy();
  });

  it("401: session expired notice", async () => {
    setup();
    fakeFetch([], (call) => (call.url.endsWith("/auth/refresh") ? apiError(401, "unauthenticated") : routes({ issue: () => apiError(401, "unauthenticated") })(call)));
    view();
    expect(await screen.findByText("Sesión terminada")).toBeTruthy();
    expect(sessionStatus.value).toBe("expired");
  });

  it("success: detail, escaped description, links to workflow, reviews and GitHub", async () => {
    setup();
    const r = review({ issueId: ISSUE.id, decision: "approved" });
    fakeFetch([], routes({ reviews: () => json(200, { items: [r], nextCursor: null }) }));
    view();
    const h1 = await screen.findByRole("heading", { level: 1, name: ISSUE.title });
    expect(h1.getAttribute("tabindex")).toBe("-1");
    await waitFor(() => expect(document.title).toBe(`${ISSUE.title} · Intelligence`));
    expect(screen.getByText("Agente")).toBeTruthy();
    expect(screen.getAllByText("Abierto").length).toBeGreaterThan(0);

    // Description is text, never HTML.
    expect(document.querySelector(".iss-body script")).toBeNull();
    expect(document.querySelector(".iss-body")?.textContent).toContain('<script>alert("x")</script>');

    await waitFor(() => expect(screen.getAllByText("acme-ficticia/api").length).toBeGreaterThan(0));
    expect(screen.getByText("revisora-ficticia", { selector: "dd" })).toBeTruthy();
    expect(screen.getByText("dev-ficticio")).toBeTruthy();
    expect(screen.getByText(ISSUE.id).tagName).toBe("CODE");

    expect(screen.getByRole("link", { name: /Ver workflows de acme-ficticia\/api/ }).getAttribute("href")).toBe(
      `/projects/${PROJECT}/workflows?repo=${REPO_B}`,
    );
    const reviewLink = await screen.findByRole("link", { name: /Revisión/ });
    expect(reviewLink.getAttribute("href")).toBe(`/projects/${PROJECT}/reviews/${r.id}?issue=${ISSUE.id}`);
    expect(within(reviewLink.closest("li") as HTMLElement).getByText("Aprobada")).toBeTruthy();
    expect(within(reviewLink.closest("li") as HTMLElement).getByText("Zed")).toBeTruthy();

    const gh = screen.getByRole("link", { name: /Issue #42/ });
    expect(gh.getAttribute("href")).toBe("https://github.com/acme-ficticia/api/issues/42");
    expect(gh.getAttribute("rel")).toBe("noopener noreferrer");
    expect(gh.getAttribute("target")).toBe("_blank");

    expect(await screen.findByText("Ningún evento cargado es de este issue.")).toBeTruthy();
  });

  it("requests a review, keeps what was typed on error, and refreshes the list", async () => {
    setup("developer");
    let attempts = 0;
    const created = review({ issueId: ISSUE.id });
    const { calls } = fakeFetch(
      [],
      routes({
        reviews: () => json(200, { items: attempts > 1 ? [created] : [], nextCursor: null }),
        post: () =>
          ++attempts === 1
            ? apiError(400, "validation_failed", { details: [{ path: "body.reviewerUserId", issue: "cannot review" }] })
            : json(201, created),
      }),
    );
    view();
    const comment = (await screen.findByLabelText("Comentario para la revisión")) as HTMLTextAreaElement;
    await screen.findByRole("option", { name: "revisora-ficticia" });
    // The author cannot review their own issue.
    expect(screen.queryByRole("option", { name: "dev-ficticio" })).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText("Quién revisa"), MATE);
    await userEvent.type(comment, "Texto ficticio");
    await userEvent.click(screen.getByRole("button", { name: "Pedir revisión" }));
    expect(await screen.findByText(/Esa persona no puede revisar en este proyecto/)).toBeTruthy();
    expect(comment.value).toBe("Texto ficticio");
    await userEvent.click(screen.getByRole("button", { name: "Pedir revisión" }));
    expect(await screen.findByRole("link", { name: /^Revisión/ })).toBeTruthy();
    expect(calls.filter((c) => c.method === "POST").at(-1)?.body).toEqual({ reviewerUserId: MATE, comment: "Texto ficticio" });
    await waitFor(() => expect(screen.queryByRole("button", { name: "Pedir revisión" })).toBeNull());
  });

  it("empty reviews: says none was requested", async () => {
    setup();
    fakeFetch([], routes({}));
    view();
    expect(await screen.findByText("Aún no se ha pedido ninguna revisión para este issue.")).toBeTruthy();
  });
});

describe("IssueView actions", () => {
  it("close asks for confirmation, then updates the status", async () => {
    setup();
    const { calls } = fakeFetch([], routes({ post: () => json(200, { ...ISSUE, status: "closed" }) }));
    view();
    await screen.findByRole("heading", { level: 1, name: ISSUE.title });
    await userEvent.click(screen.getByRole("button", { name: "Cerrar issue" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/no permite reabrirlo/)).toBeTruthy();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    await userEvent.click(within(dialog).getByRole("button", { name: "Cerrar issue" }));
    await waitFor(() => expect(screen.getAllByText("Cerrado").length).toBeGreaterThan(0));
    expect(calls.find((c) => c.method === "POST")?.url).toBe(`${URL_ISSUE}/close`);
    expect(toasts.value.map((t) => t.message)).toContain("Issue cerrado.");
    expect((screen.getByRole("button", { name: "Cerrar issue" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("ready without an approved review shows the merge gate reason", async () => {
    setup();
    fakeFetch([], routes({ post: () => apiError(409, "review_required") }));
    view();
    await screen.findByRole("heading", { level: 1, name: ISSUE.title });
    await userEvent.click(screen.getByRole("button", { name: "Marcar como listo" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/revisión aprobada por alguien distinto/);
    expect(screen.getByRole("heading", { level: 1, name: ISSUE.title })).toBeTruthy();
  });

  it("ready succeeds and shows Listo", async () => {
    setup();
    fakeFetch([], routes({ post: () => json(200, { ...ISSUE, status: "ready" }) }));
    view();
    await screen.findByRole("heading", { level: 1, name: ISSUE.title });
    await userEvent.click(screen.getByRole("button", { name: "Marcar como listo" }));
    await waitFor(() => expect(screen.getAllByText("Listo").length).toBeGreaterThan(0));
    expect(toasts.value.map((t) => t.message)).toContain("Issue marcado como listo.");
  });

  it("viewer: actions disabled with the reason", async () => {
    setup("viewer");
    fakeFetch([], routes({}));
    view();
    await screen.findByRole("heading", { level: 1, name: ISSUE.title });
    const ready = screen.getByRole("button", { name: "Marcar como listo" }) as HTMLButtonElement;
    expect(ready.disabled).toBe(true);
    expect(document.getElementById(ready.getAttribute("aria-describedby") ?? "")?.textContent).toBe(
      "Cambiar el estado requiere rol Developer o superior.",
    );
  });

  it("403 on close keeps the view and explains", async () => {
    setup();
    fakeFetch([], routes({ post: () => apiError(403, "forbidden") }));
    view();
    await screen.findByRole("heading", { level: 1, name: ISSUE.title });
    await userEvent.click(screen.getByRole("button", { name: "Cerrar issue" }));
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Cerrar issue" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Tu rol no permite cambiar el estado de este issue.");
    expect(screen.getAllByText("Abierto").length).toBeGreaterThan(0);
  });
});
