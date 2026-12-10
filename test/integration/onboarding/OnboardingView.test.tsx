import { cleanup, render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activeOrg, availableOrgs, setAvailableOrgs } from "@/core/org";
import { getQueryData, setQueryData } from "@/core/query";
import { sessionStatus, startSession } from "@/core/session-store";
import type { OrgWithRole, Role } from "@/core/types";
import { clearToasts, ToastProvider } from "@/design-system";
import { OnboardingView } from "@/onboarding/OnboardingView";
import { progress, projectDraft, resetOnboarding } from "@/onboarding/store";
import { API, apiError, fakeFetch, json, resetCore, setupEnv, tokens, type Call } from "../../unit/core/helpers";

const ORG_ID = "0190a0b0-0000-7000-8000-000000000001";
const NEW_ORG_ID = "0190a0b0-0000-7000-8000-0000000000aa";
const PROJECT_ID = "0190a0b0-0000-7000-8000-0000000000bb";
const NOW = "2026-01-01T00:00:00.000Z";

const org = (role: Role, id = ORG_ID): OrgWithRole => ({
  id,
  name: "Acme Demo",
  slug: "acme-demo",
  ownerUserId: "u1",
  plan: "free",
  createdAt: NOW,
  role,
});
const project = { id: PROJECT_ID, organizationId: ORG_ID, name: "Tienda Demo", description: "", createdByUserId: "u1", createdAt: NOW, updatedAt: NOW };
const repo = { id: "r1", projectId: PROJECT_ID, provider: "github", owner: "acme", name: "web", providerRepoId: 1, installationId: 42, defaultBranch: "main", createdAt: NOW };
const emptyPage = { items: [], nextCursor: null };

type Handler = (call: Call) => Response | Promise<Response> | undefined;

/** Fake API by method + path suffix. Unknown requests fail the test. */
function api(handlers: Record<string, Handler>) {
  return fakeFetch([], (call) => {
    const path = call.url.replace(API, "").split("?")[0];
    const h = handlers[`${call.method} ${path}`];
    if (!h) throw new Error(`unexpected ${call.method} ${path}`);
    return h(call);
  });
}

function renderView() {
  return render(
    <ToastProvider>
      <OnboardingView />
    </ToastProvider>,
  );
}

/** Alerts inside the step panel (the toast region is an alert too). */
const panelAlert = () => within(document.querySelector<HTMLElement>(".onb-panel")!).findByRole("alert");
const panelAlertNow = () => within(document.querySelector<HTMLElement>(".onb-panel")!).getByRole("alert");

const stepTitle = () => screen.getByRole("heading", { level: 2, name: (_n, el) => el.id === "onb-step-title" });

beforeEach(() => {
  setupEnv();
  resetCore();
  resetOnboarding();
  clearToasts();
  sessionStorage.clear();
  localStorage.clear();
  history.replaceState(null, "", "/onboarding");
  startSession(tokens(1));
});
afterEach(async () => {
  // Unmount while fetch is still stubbed. Preact runs effect cleanups after the
  // next frame, so wait for it: no late request may reach the real fetch.
  cleanup();
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("OnboardingView", () => {
  it("has a focusable h1, the document title and a stepper", async () => {
    api({});
    renderView();
    expect(screen.getByRole("heading", { level: 1, name: "Primer proyecto" }).getAttribute("tabindex")).toBe("-1");
    await waitFor(() => expect(document.title).toBe("Primer proyecto · Intelligence"));
    const steps = within(screen.getByRole("list", { name: "Pasos" })).getAllByRole("listitem");
    expect(steps.map((s) => s.querySelector(".onb-steps__label")?.textContent)).toEqual([
      "Organización",
      "Proyecto",
      "Repositorio",
      "Primer issue",
    ]);
    expect(steps[0]!.getAttribute("aria-current")).toBe("step");
  });

  describe("organization step (no org yet)", () => {
    it("validates per field in Spanish, without calling the API, and focuses the first invalid field", async () => {
      const { calls } = api({});
      renderView();
      expect(stepTitle().textContent).toBe("Crea tu organización");
      await userEvent.click(screen.getByRole("button", { name: "Crear organización" }));
      const name = screen.getByLabelText(/Nombre de la organización/);
      expect(name.getAttribute("aria-invalid")).toBe("true");
      expect(screen.getByLabelText(/Identificador/).getAttribute("aria-invalid")).toBe("true");
      expect(panelAlertNow().textContent).toContain("Revisa los 2 campos marcados");
      expect(document.getElementById(`${name.id}-error`)?.textContent).toContain("de 1 a 120 caracteres");
      expect(name.getAttribute("aria-describedby")).toContain(`${name.id}-error`);
      await waitFor(() => expect(document.activeElement).toBe(name));
      expect(calls).toHaveLength(0);
    });

    it("suggests a slug, creates the org with an Idempotency-Key and moves to the project step", async () => {
      const { calls } = api({
        "POST /orgs": () => json(201, { ...org("owner", NEW_ORG_ID), role: undefined }),
        [`GET /orgs/${NEW_ORG_ID}/projects`]: () => json(200, emptyPage),
      });
      renderView();
      await userEvent.type(screen.getByLabelText(/Nombre de la organización/), "Café Demo");
      expect((screen.getByLabelText(/Identificador/) as HTMLInputElement).value).toBe("cafe-demo");
      await userEvent.click(screen.getByRole("button", { name: "Crear organización" }));

      await waitFor(() => expect(stepTitle().textContent).toBe("Crea tu primer proyecto"));
      const post = calls.find((c) => c.method === "POST")!;
      expect(post.body).toEqual({ name: "Café Demo", slug: "cafe-demo" });
      expect(post.headers.get("Idempotency-Key")).toBeTruthy();
      expect(activeOrg.value).toMatchObject({ id: NEW_ORG_ID, role: "owner" });
      expect(availableOrgs.value.map((o) => o.id)).toEqual([NEW_ORG_ID]);
      expect(await screen.findByText("Organización creada.")).toBeTruthy();
      await waitFor(() => expect(document.activeElement).toBe(stepTitle()));
    });

    it("maps a slug conflict to the slug field and keeps what was typed", async () => {
      api({ "POST /orgs": () => apiError(409, "conflict") });
      renderView();
      await userEvent.type(screen.getByLabelText(/Nombre de la organización/), "Acme");
      const slug = screen.getByLabelText(/Identificador/) as HTMLInputElement;
      await userEvent.clear(slug);
      await userEvent.type(slug, "acme-taken");
      await userEvent.click(screen.getByRole("button", { name: "Crear organización" }));
      await waitFor(() => expect(slug.getAttribute("aria-invalid")).toBe("true"));
      expect(document.getElementById(`${slug.id}-error`)?.textContent).toContain("ya está en uso");
      expect(slug.value).toBe("acme-taken");
      expect((screen.getByLabelText(/Nombre de la organización/) as HTMLInputElement).value).toBe("Acme");
      expect(document.body.textContent).not.toContain("internal server text");
    });
  });

  describe("project step", () => {
    beforeEach(() => setAvailableOrgs([org("owner")]));

    it("shows a skeleton while checking, then an error with retry, then the form", async () => {
      let attempt = 0;
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      api({
        [`GET /orgs/${ORG_ID}/projects`]: async () => {
          attempt++;
          if (attempt === 1) {
            await gate;
            return apiError(500, "internal_error", { requestId: "req-probe" });
          }
          return json(200, emptyPage);
        },
      });
      const { container } = renderView();
      expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
      release();
      const alert = await panelAlert();
      expect(alert.textContent).toContain("Algo falló de nuestro lado");
      expect(alert.textContent).toContain("req-probe");
      await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
      expect(await screen.findByLabelText(/Nombre del proyecto/)).toBeTruthy();
    });

    it("offers the list when the org already has projects, and the form on request", async () => {
      api({ [`GET /orgs/${ORG_ID}/projects`]: () => json(200, { items: [project], nextCursor: null }) });
      renderView();
      expect(await screen.findByText("Tu organización ya tiene proyectos")).toBeTruthy();
      expect(screen.getByRole("link", { name: "Ir a proyectos" }).getAttribute("href")).toBe("/projects");
      await userEvent.click(screen.getByRole("button", { name: "Crear otro proyecto" }));
      expect(screen.getByLabelText(/Nombre del proyecto/)).toBeTruthy();
    });

    it("maps API validation errors to the exact field and keeps the input", async () => {
      api({
        [`GET /orgs/${ORG_ID}/projects`]: () => json(200, emptyPage),
        [`POST /orgs/${ORG_ID}/projects`]: () =>
          apiError(400, "validation_failed", { details: [{ path: "body.description", issue: "Too big" }] }),
      });
      renderView();
      await userEvent.type(await screen.findByLabelText(/Nombre del proyecto/), "Tienda Demo");
      await userEvent.type(screen.getByLabelText(/Descripción/), "Texto ficticio");
      await userEvent.click(screen.getByRole("button", { name: "Crear proyecto" }));
      const desc = screen.getByLabelText(/Descripción/) as HTMLTextAreaElement;
      await waitFor(() => expect(desc.getAttribute("aria-invalid")).toBe("true"));
      expect(document.getElementById(`${desc.id}-error`)?.textContent).toContain("2000");
      expect(desc.value).toBe("Texto ficticio");
      expect((screen.getByLabelText(/Nombre del proyecto/) as HTMLInputElement).value).toBe("Tienda Demo");
      await waitFor(() => expect(document.activeElement).toBe(desc));
    });

    it("blocks double submit and invalidates the org's project queries on success", async () => {
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      const { calls } = api({
        [`GET /orgs/${ORG_ID}/projects`]: () => json(200, emptyPage),
        [`POST /orgs/${ORG_ID}/projects`]: async () => {
          await gate;
          return json(201, project);
        },
      });
      setQueryData(`org:${ORG_ID}:projects`, { items: [], nextCursor: null });
      renderView();
      await userEvent.type(await screen.findByLabelText(/Nombre del proyecto/), "Tienda Demo");
      const submit = screen.getByRole("button", { name: "Crear proyecto" });
      await userEvent.click(submit);
      await userEvent.click(submit);
      expect(submit.getAttribute("aria-busy")).toBe("true");
      release();
      await waitFor(() => expect(stepTitle().textContent).toBe("Conecta el primer repositorio"));
      expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);
      expect(calls.find((c) => c.method === "POST")!.body).toEqual({ name: "Tienda Demo", description: "" });
      expect(getQueryData(`org:${ORG_ID}:projects`)).toBeUndefined();
      expect(await screen.findByText("Proyecto creado.")).toBeTruthy();
      expect(progress.value).toMatchObject({ orgId: ORG_ID, projectId: PROJECT_ID });
    });

    it("explains the role needed when the user cannot create projects", () => {
      setAvailableOrgs([org("developer")]);
      const { calls } = api({});
      renderView();
      expect(stepTitle().textContent).toBe("Necesitas otro rol");
      expect(document.body.textContent).toContain("requiere el rol Owner");
      expect(document.body.textContent).toContain("Tu rol es Developer");
      expect(screen.queryByRole("button", { name: "Crear proyecto" })).toBeNull();
      expect(calls).toHaveLength(0);
    });

    it("on an expired session keeps the draft in memory and marks the session expired", async () => {
      api({
        [`GET /orgs/${ORG_ID}/projects`]: () => json(200, emptyPage),
        [`POST /orgs/${ORG_ID}/projects`]: () => apiError(401, "unauthenticated"),
        "POST /auth/refresh": () => apiError(401, "unauthenticated"),
      });
      renderView();
      await userEvent.type(await screen.findByLabelText(/Nombre del proyecto/), "Borrador ficticio");
      await userEvent.click(screen.getByRole("button", { name: "Crear proyecto" }));
      await waitFor(() => expect(sessionStatus.value).toBe("expired"));
      expect(projectDraft.value.name).toBe("Borrador ficticio");
      expect((await panelAlert()).textContent).toContain("Tu sesión terminó");
    });
  });

  describe("repo step and finish", () => {
    beforeEach(() => {
      setAvailableOrgs([org("owner")]);
      progress.value = { orgId: ORG_ID, projectId: PROJECT_ID, projectName: "Tienda Demo", repo: null, repoDone: false };
    });

    it("validates owner, name and installation id against the backend schema", async () => {
      const { calls } = api({});
      renderView();
      await userEvent.type(screen.getByLabelText(/Propietario en GitHub/), "ac/me");
      await userEvent.type(screen.getByLabelText(/Número de instalación/), "abc");
      await userEvent.click(screen.getByRole("button", { name: "Conectar repositorio" }));
      for (const label of [/Propietario en GitHub/, /Nombre del repositorio/, /Número de instalación/]) {
        expect(screen.getByLabelText(label).getAttribute("aria-invalid")).toBe("true");
      }
      expect(calls).toHaveLength(0);
    });

    it("explains a repo the installation cannot see", async () => {
      api({ [`POST /orgs/${ORG_ID}/projects/${PROJECT_ID}/repos`]: () => apiError(404, "not_found", { requestId: "req-repo" }) });
      renderView();
      await userEvent.type(screen.getByLabelText(/Propietario en GitHub/), "acme");
      await userEvent.type(screen.getByLabelText(/Nombre del repositorio/), "web");
      await userEvent.type(screen.getByLabelText(/Número de instalación/), "42");
      await userEvent.click(screen.getByRole("button", { name: "Conectar repositorio" }));
      const alert = await panelAlert();
      expect(alert.textContent).toContain("no tiene acceso a ese repositorio");
      expect(alert.textContent).toContain("req-repo");
      expect((screen.getByLabelText(/Nombre del repositorio/) as HTMLInputElement).value).toBe("web");
    });

    it("connects the repo and ends with the CTA to the project's issues", async () => {
      const { calls } = api({ [`POST /orgs/${ORG_ID}/projects/${PROJECT_ID}/repos`]: () => json(201, repo) });
      renderView();
      await userEvent.type(screen.getByLabelText(/Propietario en GitHub/), " acme ");
      await userEvent.type(screen.getByLabelText(/Nombre del repositorio/), "web");
      await userEvent.type(screen.getByLabelText(/Número de instalación/), "42");
      await userEvent.click(screen.getByRole("button", { name: "Conectar repositorio" }));
      await waitFor(() => expect(stepTitle().textContent).toBe("Crea tu primer issue"));
      const post = calls[0]!;
      expect(post.body).toEqual({ owner: "acme", name: "web", installationId: 42 });
      expect(post.headers.get("Idempotency-Key")).toBeTruthy();
      expect(screen.getByText("acme/web")).toBeTruthy();
      expect(screen.getByRole("link", { name: "Ir a los issues del proyecto" }).getAttribute("href")).toBe(
        `/projects/${PROJECT_ID}/issues`,
      );
      expect(await screen.findByText("Repositorio conectado.")).toBeTruthy();
    });

    it("lets the user connect the repo later", async () => {
      const { calls } = api({});
      renderView();
      await userEvent.click(screen.getByRole("button", { name: "Conectar más tarde" }));
      expect(stepTitle().textContent).toBe("Crea tu primer issue");
      expect(document.body.textContent).toContain("Puedes conectar repositorios más tarde");
      expect(calls).toHaveLength(0);
    });

    it("lets roles without repo:manage continue without a repo", async () => {
      setAvailableOrgs([org("reviewer")]);
      api({});
      renderView();
      expect(document.body.textContent).toContain("Conectar repositorios en");
      expect(document.body.textContent).toContain("requiere el rol Developer");
      await userEvent.click(screen.getByRole("button", { name: "Continuar sin repositorio" }));
      expect(stepTitle().textContent).toBe("Crea tu primer issue");
    });
  });

  it("keeps no token in browser storage across the flow", async () => {
    setAvailableOrgs([org("owner")]);
    api({
      [`GET /orgs/${ORG_ID}/projects`]: () => json(200, emptyPage),
      [`POST /orgs/${ORG_ID}/projects`]: () => json(201, project),
    });
    renderView();
    await userEvent.type(await screen.findByLabelText(/Nombre del proyecto/), "Tienda Demo");
    await userEvent.click(screen.getByRole("button", { name: "Crear proyecto" }));
    await waitFor(() => expect(stepTitle().textContent).toBe("Conecta el primer repositorio"));
    const dump = JSON.stringify({ ...sessionStorage, ...localStorage });
    expect(dump).not.toContain("access-1");
    expect(dump).not.toContain("int_rt_1");
  });
});
