import { fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ToastProvider } from "@/design-system";
import { ProjectView } from "@/projects/ProjectView";
import { repoDrafts } from "@/projects/store";
import {
  ORG_ID,
  PROJECT_ID,
  REPO_A,
  REPO_B,
  apiError,
  fakeApi,
  issue,
  json,
  page,
  project,
  repo,
  review,
  run,
  setupProjects,
  teardownProjects,
  workflow,
  type Handler,
} from "./helpers";

const P = `/orgs/${ORG_ID}/projects/${PROJECT_ID}`;
const theProject = project(1, { id: PROJECT_ID, name: "Proyecto multi-repo ficticio", description: "Tienda ficticia" });
const w1 = workflow(1);
const w2 = workflow(2);
const inReview = [issue(20, "in_review", REPO_A), issue(21, "in_review", REPO_B)];

function routes(over: Record<string, Handler | Response> = {}): Record<string, Handler | Response> {
  return {
    [`GET ${P}`]: json(200, theProject),
    [`GET ${P}/repos`]: page([repo(REPO_B, "api-ficticia"), repo(REPO_A, "web-ficticia")]),
    [`GET ${P}/issues`]: (_c, url) =>
      url.searchParams.get("status") === "in_review"
        ? page(inReview)
        : page([issue(1, "open", REPO_A), issue(2, "open", REPO_A), issue(3, "open", REPO_B), issue(4, "open", null)]),
    [`GET ${P}/workflows`]: page([w2, w1]),
    [`GET ${P}/workflows/${w1.id}/runs`]: page([run("in_progress")]),
    [`GET ${P}/workflows/${w2.id}/runs`]: page([run("completed")]),
    [`GET ${P}/issues/${inReview[0]!.id}/reviews`]: page([review("pending")]),
    [`GET ${P}/issues/${inReview[1]!.id}/reviews`]: page([review("approved")]),
    ...over,
  };
}

function renderView() {
  return render(
    <ToastProvider>
      <ProjectView id={PROJECT_ID} />
    </ToastProvider>,
  );
}

beforeEach(() => setupProjects("owner"));
afterEach(teardownProjects);

describe("ProjectView", () => {
  it("shows a skeleton while loading with a focusable h1", () => {
    fakeApi({ [`GET ${P}`]: () => new Promise<Response>(() => undefined) as unknown as Response });
    renderView();
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.getAttribute("tabindex")).toBe("-1");
    expect(h1.textContent).toContain("Cargando proyecto");
    expect(document.querySelector('[aria-busy="true"]')).toBeTruthy();
  });

  it("summarizes issues, workflows and reviews with links, readable at a glance", async () => {
    const api = fakeApi(routes());
    renderView();
    const h1 = await screen.findByRole("heading", { level: 1, name: "Proyecto multi-repo ficticio" });
    expect(h1.getAttribute("tabindex")).toBe("-1");
    await waitFor(() => expect(document.title).toBe("Proyecto multi-repo ficticio · Intelligence"));

    const summary = screen.getByRole("region", { name: "Estado del proyecto" });
    await waitFor(() => expect(within(summary).queryByText("Cargando…")).toBeNull());
    const issuesCard = within(summary).getByRole("heading", { name: "Issues abiertos" }).closest("article") as HTMLElement;
    expect(issuesCard.textContent).toContain("4");
    expect(within(issuesCard).getByRole("link", { name: "Ver issues" }).getAttribute("href")).toBe(`/projects/${PROJECT_ID}/issues`);

    const wfCard = within(summary).getByRole("heading", { name: "Workflows en curso" }).closest("article") as HTMLElement;
    expect(wfCard.textContent).toContain("1 corriendo ahora");
    expect(wfCard.textContent).toContain("Último run de 2 workflows");
    expect(within(wfCard).getByRole("link", { name: "Ver workflows" }).getAttribute("href")).toBe(`/projects/${PROJECT_ID}/workflows`);

    const rvCard = within(summary).getByRole("heading", { name: "Esperan revisión" }).closest("article") as HTMLElement;
    expect(rvCard.textContent).toContain("1 espera decisión");
    expect(rvCard.textContent).toContain("De 2 issues en revisión");
    expect(within(rvCard).getByRole("link", { name: "Ver revisiones" }).getAttribute("href")).toBe(`/projects/${PROJECT_ID}/reviews`);

    // Only the first page is read, with the limits of the contract.
    const openCall = api.calls.find((c) => new URL(c.url).searchParams.get("status") === "open");
    expect(new URL(openCall!.url).searchParams.get("limit")).toBe("100");
    expect(api.calls.every((c) => !new URL(c.url).searchParams.get("cursor"))).toBe(true);
  });

  it("lists connected repos and repo filter chips that link to the issues list", async () => {
    fakeApi(routes());
    renderView();
    const filters = await screen.findByRole("navigation", { name: "Issues por repositorio" });
    const chipA = within(filters).getByRole("link", { name: /acme-ficticia\/web-ficticia/ });
    expect(chipA.getAttribute("href")).toBe(`/projects/${PROJECT_ID}/issues?repo=${REPO_A}`);
    await waitFor(() => expect(chipA.textContent).toContain("2"));
    expect(within(filters).getByRole("link", { name: /api-ficticia/ }).getAttribute("href")).toBe(
      `/projects/${PROJECT_ID}/issues?repo=${REPO_B}`,
    );
    expect(within(filters).getByRole("link", { name: "Todos los repos" }).getAttribute("href")).toBe(`/projects/${PROJECT_ID}/issues`);
    const gh = screen.getAllByRole("link", { name: /Abrir en GitHub/ });
    expect(gh[0]?.getAttribute("href")).toBe("https://github.com/acme-ficticia/api-ficticia");
    expect(gh[0]?.getAttribute("rel")).toBe("noopener noreferrer");
    expect(gh[0]?.getAttribute("target")).toBe("_blank");
  });

  it("shows the empty repos state with the connect form", async () => {
    fakeApi(routes({ [`GET ${P}/repos`]: page([]) }));
    renderView();
    expect(await screen.findByRole("heading", { name: "Sin repositorios" })).toBeTruthy();
    expect(screen.getByRole("form", { name: "Conectar repositorio" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Issues por repositorio" })).toBeNull();
  });

  it("shows an empty summary when nothing is open, running or in review", async () => {
    fakeApi(
      routes({
        [`GET ${P}/issues`]: page([]),
        [`GET ${P}/workflows`]: page([]),
      }),
    );
    renderView();
    expect(await screen.findByText("Este proyecto aún no tiene workflows.")).toBeTruthy();
    expect(await screen.findByText("Ningún issue está en revisión.")).toBeTruthy();
  });

  it("shows 404 as not found", async () => {
    fakeApi({ [`GET ${P}`]: apiError(404, "not_found") });
    renderView();
    expect(await screen.findByRole("heading", { level: 1, name: "Proyecto no encontrado" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ir a proyectos" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Estado del proyecto" })).toBeNull();
  });

  it("explains the role on 403 without showing project data", async () => {
    fakeApi({ [`GET ${P}`]: apiError(403, "forbidden") });
    renderView();
    expect(await screen.findByRole("heading", { level: 1, name: "Sin acceso al proyecto" })).toBeTruthy();
    expect(screen.getByText(/Necesitas el rol Viewer o superior/)).toBeTruthy();
    expect(screen.queryByText("Proyecto multi-repo ficticio")).toBeNull();
  });

  it("shows the expired session state on 401", async () => {
    fakeApi({ [`GET ${P}`]: apiError(401, "unauthenticated") });
    renderView();
    expect(await screen.findByRole("heading", { name: "Sesión expirada" })).toBeTruthy();
  });

  it("shows an API error and retries", async () => {
    let n = 0;
    fakeApi(routes({ [`GET ${P}`]: () => (++n === 1 ? apiError(500, "internal_error") : json(200, theProject)) }));
    renderView();
    expect(await screen.findByRole("heading", { name: "No pudimos cargar este proyecto" })).toBeTruthy();
    expect(document.body.textContent).not.toContain("internal server text");
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Proyecto multi-repo ficticio" })).toBeTruthy();
  });

  it("isolates a failing summary panel and lets it retry", async () => {
    let n = 0;
    fakeApi(routes({ [`GET ${P}/workflows`]: () => (++n === 1 ? apiError(500, "internal_error") : page([w1])) }));
    renderView();
    const summary = await screen.findByRole("region", { name: "Estado del proyecto" });
    const wfCard = within(summary).getByRole("heading", { name: "Workflows en curso" }).closest("article") as HTMLElement;
    await within(wfCard).findByText(/Algo falló de nuestro lado/);
    expect(await within(summary).findByText(/4/)).toBeTruthy();
    fireEvent.click(within(wfCard).getByRole("button", { name: "Reintentar" }));
    expect(await within(wfCard).findByText("Último run de 1 workflow.")).toBeTruthy();
  });

  it("explains a 403 inside the repos panel", async () => {
    fakeApi(routes({ [`GET ${P}/repos`]: apiError(403, "forbidden") }));
    renderView();
    expect(await screen.findByText(/Tu rol no permite ver los repositorios/)).toBeTruthy();
  });

  it("connects a repo and shows it without reloading", async () => {
    const connected = repo("01900000-0000-7000-8000-0000000000c3", "nuevo-ficticio");
    const api = fakeApi(routes({ [`POST ${P}/repos`]: json(201, connected) }));
    renderView();
    await screen.findByRole("navigation", { name: "Issues por repositorio" });
    const form = screen.getByRole("form", { name: "Conectar repositorio" });
    fireEvent.input(within(form).getByLabelText(/Propietario/), { target: { value: "acme-ficticia" } });
    fireEvent.input(within(form).getByLabelText(/^Repositorio/), { target: { value: "nuevo-ficticio" } });
    fireEvent.input(within(form).getByLabelText(/ID de instalación/), { target: { value: "42" } });
    fireEvent.click(within(form).getByRole("button", { name: "Conectar repositorio" }));
    expect(await screen.findByText("Repositorio acme-ficticia/nuevo-ficticio conectado.")).toBeTruthy();
    const chips = screen.getByRole("navigation", { name: "Issues por repositorio" });
    expect(within(chips).getByRole("link", { name: /nuevo-ficticio/ })).toBeTruthy();
    const post = api.calls.find((c) => c.method === "POST");
    expect(post?.body).toEqual({ owner: "acme-ficticia", name: "nuevo-ficticio", installationId: 42 });
    expect(post?.headers.get("Idempotency-Key")).toBeTruthy();
    expect(api.calls.filter((c) => c.url.includes("/repos") && c.method === "GET")).toHaveLength(1);
    expect((within(form).getByLabelText(/Propietario/) as HTMLInputElement).value).toBe("");
  });

  it("validates the connect form and keeps input on API errors", async () => {
    let posts = 0;
    fakeApi(
      routes({
        [`POST ${P}/repos`]: () => (++posts === 1 ? apiError(409, "conflict") : apiError(404, "not_found")),
      }),
    );
    renderView();
    const form = await screen.findByRole("form", { name: "Conectar repositorio" });
    fireEvent.input(within(form).getByLabelText(/Propietario/), { target: { value: "no válido!" } });
    fireEvent.input(within(form).getByLabelText(/ID de instalación/), { target: { value: "-3" } });
    fireEvent.click(within(form).getByRole("button", { name: "Conectar repositorio" }));
    expect(await within(form).findAllByText(/Usa letras, números y guiones/)).not.toHaveLength(0);
    expect(within(form).getAllByText(/Escribe el nombre del repositorio/).length).toBeGreaterThan(0);
    expect(within(form).getAllByText(/entero positivo/).length).toBeGreaterThan(0);
    expect(posts).toBe(0);

    fireEvent.input(within(form).getByLabelText(/Propietario/), { target: { value: "acme-ficticia" } });
    fireEvent.input(within(form).getByLabelText(/^Repositorio/), { target: { value: "web-ficticia" } });
    fireEvent.input(within(form).getByLabelText(/ID de instalación/), { target: { value: "42" } });
    fireEvent.click(within(form).getByRole("button", { name: "Conectar repositorio" }));
    expect(await within(form).findByText("Ese repositorio ya está conectado a este proyecto.")).toBeTruthy();
    fireEvent.click(within(form).getByRole("button", { name: "Conectar repositorio" }));
    expect(await within(form).findByText(/GitHub no encontró ese repositorio/)).toBeTruthy();
    expect((within(form).getByLabelText(/^Repositorio/) as HTMLInputElement).value).toBe("web-ficticia");
    expect(repoDrafts.value[PROJECT_ID]?.owner).toBe("acme-ficticia");
  });

  it("explains a 403 on connect even when the form was shown", async () => {
    fakeApi(routes({ [`POST ${P}/repos`]: apiError(403, "forbidden") }));
    renderView();
    const form = await screen.findByRole("form", { name: "Conectar repositorio" });
    fireEvent.input(within(form).getByLabelText(/Propietario/), { target: { value: "acme-ficticia" } });
    fireEvent.input(within(form).getByLabelText(/^Repositorio/), { target: { value: "x" } });
    fireEvent.input(within(form).getByLabelText(/ID de instalación/), { target: { value: "1" } });
    fireEvent.click(within(form).getByRole("button", { name: "Conectar repositorio" }));
    expect(await within(form).findByText(/Conectar repos requiere el rol Developer o superior/)).toBeTruthy();
  });

  describe.each([
    ["owner", true],
    ["developer", true],
    ["reviewer", false],
    ["viewer", false],
  ] as const)("as %s", (role, canConnect) => {
    it(`${canConnect ? "shows" : "hides"} the connect form`, async () => {
      setupProjects(role);
      fakeApi(routes());
      renderView();
      await screen.findByRole("heading", { level: 1, name: "Proyecto multi-repo ficticio" });
      await screen.findByRole("navigation", { name: "Issues por repositorio" });
      expect(screen.queryByRole("form", { name: "Conectar repositorio" }) !== null).toBe(canConnect);
      expect(screen.queryByText(/Conectar repositorios requiere el rol Developer o superior/) !== null).toBe(!canConnect);
    });
  });
});
