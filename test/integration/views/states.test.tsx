import { render, screen, waitFor } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import type { ComponentChild } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import { ActivityView } from "@/activity/ActivityView";
import { sessionStatus } from "@/core/session-store";
import { SessionProvider } from "@/core";
import { ReviewsView } from "@/reviews/ReviewsView";
import { ReviewView } from "@/reviews/ReviewView";
import { ServicesView } from "@/services/ServicesView";
import { SettingsView } from "@/settings/SettingsView";
import { RunView } from "@/workflows/RunView";
import { WorkflowsView } from "@/workflows/WorkflowsView";
import { fakeFetch, type Call } from "../../unit/core/helpers";
import { apiError, json, PROJECT, setup, sideData, teardown } from "../issues/helpers";

/** The states every phase 2 view shares: loading, empty, error with retry, 403 and 401. */

afterEach(teardown);

const ID = "0190d000-0000-7000-8000-000000000001";
const PARENT = "0190d000-0000-7000-8000-0000000000aa";

interface Case {
  name: string;
  h1: string;
  view: () => ComponentChild;
  url: string;
  /** Matches the request whose state the view shows. */
  main: RegExp;
  what: string;
  loading: string;
  /** Text of the empty (or not found) state. */
  empty: RegExp;
}

const CASES: Case[] = [
  {
    name: "WorkflowsView",
    h1: "Workflows",
    view: () => <WorkflowsView id={PROJECT} />,
    url: `/projects/${PROJECT}/workflows`,
    main: /\/workflows$/,
    what: "los workflows",
    loading: "Cargando workflows…",
    empty: /sincroniza sus workflows desde GitHub/,
  },
  {
    name: "RunView",
    h1: "Run",
    view: () => <RunView id={PROJECT} runId={ID} />,
    url: `/projects/${PROJECT}/workflows/${ID}?workflow=${PARENT}`,
    main: /\/runs$/,
    what: "este run",
    loading: "Cargando run…",
    empty: /Este run no existe/,
  },
  {
    name: "ReviewsView",
    h1: "Revisiones",
    view: () => <ReviewsView id={PROJECT} />,
    url: `/projects/${PROJECT}/reviews`,
    main: /\/issues$/,
    what: "la cola de revisión",
    loading: "Cargando revisiones…",
    empty: /Nada espera revisión/,
  },
  {
    name: "ReviewView",
    h1: "Puerta de merge",
    view: () => <ReviewView id={PROJECT} reviewId={ID} />,
    url: `/projects/${PROJECT}/reviews/${ID}?issue=${PARENT}`,
    main: /\/reviews$/,
    what: "esta revisión",
    loading: "Cargando revisión…",
    empty: /Esta revisión no existe/,
  },
  {
    name: "ServicesView",
    h1: "Servicios",
    view: () => <ServicesView id={PROJECT} />,
    url: `/projects/${PROJECT}/services`,
    main: /\/services$/,
    what: "los servicios",
    loading: "Cargando servicios…",
    empty: /no tiene servicios conectados/,
  },
  {
    name: "ActivityView",
    h1: "Actividad",
    view: () => <ActivityView id={PROJECT} />,
    url: `/projects/${PROJECT}/activity`,
    main: /\/audit$/,
    what: "la actividad",
    loading: "Cargando actividad…",
    empty: /Aún no hay actividad cargada/,
  },
  {
    name: "SettingsView",
    h1: "Ajustes",
    view: () => <SettingsView />,
    url: "/settings",
    main: /\/members$/,
    what: "los miembros",
    loading: "Cargando miembros…",
    empty: /no tiene miembros visibles/,
  },
];

const EMPTY = { items: [], nextCursor: null };

function mount(c: Case, main: (call: Call) => Response | Promise<Response>) {
  setup("owner", c.url);
  fakeFetch([], (call) => {
    const path = new URL(call.url).pathname;
    if (path.endsWith("/auth/refresh")) return apiError(401, "unauthenticated");
    if (call.method === "GET" && c.main.test(path)) return main(call);
    return sideData(call) ?? json(200, EMPTY);
  });
  render(<SessionProvider>{c.view()}</SessionProvider>);
}

describe.each(CASES)("$name states", (c) => {
  it("loading: one focusable h1 and a busy region", () => {
    mount(c, () => new Promise<Response>(() => undefined));
    const h1 = screen.getAllByRole("heading", { level: 1 });
    expect(h1).toHaveLength(1);
    expect(h1[0]?.textContent).toBe(c.h1);
    expect(h1[0]?.getAttribute("tabindex")).toBe("-1");
    expect(screen.getByText(c.loading).closest("[aria-busy='true']")).toBeTruthy();
  });

  it("empty", async () => {
    mount(c, () => json(200, EMPTY));
    expect(await screen.findByText(c.empty)).toBeTruthy();
  });

  it("error: own text, reference and a retry that recovers", async () => {
    let n = 0;
    mount(c, () => (++n === 1 ? apiError(500, "internal_error", { requestId: "req-ficticio-9" }) : json(200, EMPTY)));
    expect(await screen.findByText(`No pudimos cargar ${c.what}`)).toBeTruthy();
    expect(screen.getByText("req-ficticio-9")).toBeTruthy();
    expect(screen.queryByText(/internal server text/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText(c.empty)).toBeTruthy();
  });

  it("403: explains the role", async () => {
    mount(c, () => apiError(403, "forbidden"));
    expect(await screen.findByText("Sin permiso")).toBeTruthy();
    expect(screen.getByText(/Necesitas rol/)).toBeTruthy();
  });

  it("401: the session expires", async () => {
    mount(c, () => apiError(401, "unauthenticated"));
    expect(await screen.findByText("Sesión terminada")).toBeTruthy();
    await waitFor(() => expect(sessionStatus.value).toBe("expired"));
  });
});
