import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ToastProvider } from "@/design-system";
import { ProjectsView } from "@/projects/ProjectsView";
import { projectDraft } from "@/projects/store";
import { setActiveOrg } from "@/core/org";
import { ORG_ID, apiError, fakeApi, json, page, project, setupProjects, teardownProjects } from "./helpers";

const LIST = `GET /orgs/${ORG_ID}/projects`;
const CREATE = `POST /orgs/${ORG_ID}/projects`;

function renderView() {
  return render(
    <ToastProvider>
      <ProjectsView />
    </ToastProvider>,
  );
}

beforeEach(() => setupProjects("owner"));
afterEach(teardownProjects);

describe("ProjectsView", () => {
  it("shows a skeleton while loading, with a focusable h1 and document title", async () => {
    fakeApi({ [LIST]: () => new Promise<Response>(() => undefined) as unknown as Response });
    renderView();
    const h1 = screen.getByRole("heading", { level: 1, name: "Proyectos" });
    expect(h1.getAttribute("tabindex")).toBe("-1");
    expect(screen.getByText("Cargando proyectos…")).toBeTruthy();
    expect(document.querySelector('[aria-busy="true"]')).toBeTruthy();
    expect(document.title).toBe("Proyectos · Intelligence");
  });

  it("lists projects with links and dates", async () => {
    fakeApi({ [LIST]: page([project(2), project(1)]) });
    renderView();
    const link = await screen.findByRole("link", { name: "Proyecto ficticio 2" });
    expect(link.getAttribute("href")).toBe(`/projects/${project(2).id}`);
    expect(screen.getByText("Descripción ficticia 1")).toBeTruthy();
    expect(screen.getByText("2 proyectos cargados")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cargar más" })).toBeNull();
  });

  it("shows the empty state with the action to create", async () => {
    fakeApi({ [LIST]: page([]) });
    renderView();
    expect(await screen.findByRole("heading", { name: "Aún no hay proyectos" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Crear el primer proyecto" })).toBeTruthy();
  });

  it("shows an API error without server text and retries", async () => {
    let calls = 0;
    fakeApi({
      [LIST]: () => (++calls === 1 ? apiError(500, "internal_error", { requestId: "req-ficticio-1" }) : page([project(1)])),
    });
    renderView();
    expect(await screen.findByRole("heading", { name: "No pudimos cargar los proyectos" })).toBeTruthy();
    expect(screen.getByText("req-ficticio-1")).toBeTruthy();
    expect(document.body.textContent).not.toContain("internal server text");
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("link", { name: "Proyecto ficticio 1" })).toBeTruthy();
  });

  it("explains the role on 403", async () => {
    fakeApi({ [LIST]: apiError(403, "forbidden") });
    renderView();
    expect(await screen.findByRole("heading", { name: "Sin permisos" })).toBeTruthy();
    expect(screen.getByText(/Necesitas el rol Viewer o superior/)).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("shows the expired session state on 401", async () => {
    fakeApi({ [LIST]: apiError(401, "unauthenticated") });
    renderView();
    expect(await screen.findByRole("heading", { name: "Sesión expirada" })).toBeTruthy();
  });

  it("loads more with the keyset cursor and keeps items on a load-more error", async () => {
    const cursor = project(3).id;
    let more = 0;
    const api = fakeApi({
      [LIST]: (_c, url) => {
        if (!url.searchParams.get("cursor")) return page([project(4), project(3)], cursor);
        return ++more === 1 ? apiError(500, "internal_error") : page([project(2)]);
      },
    });
    renderView();
    fireEvent.click(await screen.findByRole("button", { name: "Cargar más" }));
    expect(await screen.findByText(/No se cargaron más proyectos/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Proyecto ficticio 4" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar cargar más" }));
    expect(await screen.findByRole("link", { name: "Proyecto ficticio 2" })).toBeTruthy();
    expect(screen.getByText("3 proyectos cargados")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Cargar más/ })).toBeNull();
    expect(api.calls.some((c) => new URL(c.url).searchParams.get("cursor") === cursor)).toBe(true);
  });

  it("creates a project and shows it first in the list without reloading", async () => {
    const created = project(9, { name: "Nuevo ficticio" });
    const api = fakeApi({ [LIST]: page([project(1)]), [CREATE]: json(201, created) });
    renderView();
    await screen.findByRole("link", { name: "Proyecto ficticio 1" });
    fireEvent.click(screen.getByRole("button", { name: "Crear proyecto" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.input(within(dialog).getByLabelText(/Nombre/), { target: { value: "  Nuevo ficticio  " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Crear proyecto" }));
    const link = await screen.findByRole("link", { name: "Nuevo ficticio" });
    const rows = screen.getAllByRole("row");
    expect(rows[1]?.textContent).toContain("Nuevo ficticio");
    expect(link).toBeTruthy();
    expect(screen.getByText("Proyecto «Nuevo ficticio» creado.")).toBeTruthy();
    const post = api.calls.find((c) => c.method === "POST");
    expect(post?.body).toEqual({ name: "Nuevo ficticio", description: "" });
    expect(post?.headers.get("Idempotency-Key")).toBeTruthy();
    expect(api.calls.filter((c) => c.method === "GET")).toHaveLength(1);
    expect(projectDraft.value.name).toBe("");
  });

  it("validates fields, maps API field errors and keeps what was typed", async () => {
    let posts = 0;
    fakeApi({
      [LIST]: page([project(1)]),
      [CREATE]: () => {
        posts++;
        return posts === 1
          ? apiError(400, "validation_failed", { details: [{ path: "body.name", issue: "Too big" }] })
          : apiError(500, "internal_error");
      },
    });
    renderView();
    await screen.findByRole("link", { name: "Proyecto ficticio 1" });
    fireEvent.click(screen.getByRole("button", { name: "Crear proyecto" }));
    const dialog = screen.getByRole("dialog");
    const submit = within(dialog).getByRole("button", { name: "Crear proyecto" });

    fireEvent.click(submit);
    const name = within(dialog).getByLabelText(/Nombre/) as HTMLInputElement;
    expect(await within(dialog).findAllByText(/Escribe un nombre/)).not.toHaveLength(0);
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(posts).toBe(0);

    fireEvent.input(name, { target: { value: "Ficticio" } });
    fireEvent.input(within(dialog).getByLabelText(/Descripción/), { target: { value: "Texto ficticio" } });
    fireEvent.click(submit);
    expect(await within(dialog).findAllByText(/La API rechazó el nombre/)).not.toHaveLength(0);
    expect(name.value).toBe("Ficticio");

    fireEvent.click(submit);
    expect(await within(dialog).findByText(/Algo falló de nuestro lado/)).toBeTruthy();
    expect(name.value).toBe("Ficticio");
    expect((within(dialog).getByLabelText(/Descripción/) as HTMLTextAreaElement).value).toBe("Texto ficticio");
  });

  it("blocks double submit", async () => {
    let resolve: (r: Response) => void = () => undefined;
    const api = fakeApi({
      [LIST]: page([]),
      [CREATE]: () => new Promise<Response>((r) => (resolve = r)) as unknown as Response,
    });
    renderView();
    await screen.findByRole("heading", { name: "Aún no hay proyectos" });
    fireEvent.click(screen.getByRole("button", { name: "Crear proyecto" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.input(within(dialog).getByLabelText(/Nombre/), { target: { value: "Ficticio" } });
    const form = dialog.querySelector("form") as HTMLFormElement;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(api.calls.filter((c) => c.method === "POST")).toHaveLength(1));
    await act(async () => resolve(json(201, project(5))));
    expect(await screen.findByRole("link", { name: "Proyecto ficticio 5" })).toBeTruthy();
    expect(api.calls.filter((c) => c.method === "POST")).toHaveLength(1);
  });

  it("explains a 403 on create even when the button was shown", async () => {
    fakeApi({ [LIST]: page([]), [CREATE]: apiError(403, "forbidden") });
    renderView();
    await screen.findByRole("heading", { name: "Aún no hay proyectos" });
    fireEvent.click(screen.getByRole("button", { name: "Crear proyecto" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.input(within(dialog).getByLabelText(/Nombre/), { target: { value: "Ficticio" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Crear proyecto" }));
    expect(await within(dialog).findByText(/Crear proyectos requiere el rol Owner/)).toBeTruthy();
  });

  it("keeps the draft in memory after a 401 on create", async () => {
    fakeApi({ [LIST]: page([]), [CREATE]: apiError(401, "unauthenticated") });
    const view = renderView();
    await screen.findByRole("heading", { name: "Aún no hay proyectos" });
    fireEvent.click(screen.getByRole("button", { name: "Crear proyecto" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.input(within(dialog).getByLabelText(/Nombre/), { target: { value: "Borrador ficticio" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Crear proyecto" }));
    expect(await within(dialog).findByText(/Lo que escribiste se conserva/)).toBeTruthy();
    view.unmount();
    expect(projectDraft.value.name).toBe("Borrador ficticio");
  });

  describe.each(["developer", "reviewer", "viewer"] as const)("as %s", (role) => {
    it("hides create and explains the role needed", async () => {
      setupProjects(role);
      fakeApi({ [LIST]: page([]) });
      renderView();
      await screen.findByRole("heading", { name: "Aún no hay proyectos" });
      expect(screen.queryByRole("button", { name: /Crear/ })).toBeNull();
      expect(screen.getByText(/Crear proyectos requiere el rol Owner/)).toBeTruthy();
    });
  });

  it("shows no data of the previous org after an org change", async () => {
    fakeApi({
      [LIST]: page([project(1)]),
      "GET /orgs/01900000-0000-7000-8000-00000000000f/projects": page([]),
    });
    renderView();
    await screen.findByRole("link", { name: "Proyecto ficticio 1" });
    act(() =>
      setActiveOrg({
        id: "01900000-0000-7000-8000-00000000000f",
        name: "Otra org ficticia",
        slug: "otra",
        ownerUserId: "u",
        plan: "free",
        createdAt: "",
        role: "owner",
      }),
    );
    expect(screen.queryByRole("link", { name: "Proyecto ficticio 1" })).toBeNull();
    expect(await screen.findByRole("heading", { name: "Aún no hay proyectos" })).toBeTruthy();
  });
});
