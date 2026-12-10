import { render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import type { Role, Service } from "@/core/types";
import { ServicesView } from "@/services/ServicesView";
import { fakeFetch } from "../../unit/core/helpers";
import { json, ORG, PROJECT, setup, teardown } from "../issues/helpers";

afterEach(teardown);

const SERVICE: Service = {
  id: "0190d000-0000-7000-8000-000000000005",
  organizationId: ORG,
  projectId: PROJECT,
  kind: "email",
  status: "failing",
  scopes: ["mail:send"],
  health: { status: "unhealthy", lastCheckedAt: "2026-12-01T10:00:00.000Z" },
  connectedByUserId: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  disconnectedAt: null,
};

function mount(role: Role, ok = true) {
  setup(role, `/projects/${PROJECT}/services`);
  fakeFetch([], (call) =>
    call.method === "POST"
      ? json(200, {
          ...SERVICE,
          status: ok ? "active" : "failing",
          health: { status: ok ? "healthy" : "unhealthy", lastCheckedAt: "2026-12-01T10:00:00.000Z" },
          test: { ok, reason: ok ? null : "internal adapter reason" },
        })
      : json(200, { items: [SERVICE], nextCursor: null }),
  );
  render(<ServicesView id={PROJECT} />);
}

describe("ServicesView", () => {
  it("shows state, health and scopes, and no credential field", async () => {
    mount("owner");
    expect(await screen.findByRole("article", { name: "Correo" })).toBeTruthy();
    expect(screen.getByText("Con fallos")).toBeTruthy();
    expect(screen.getByText("mail:send")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("re-tests a connection and updates the card", async () => {
    mount("owner");
    await userEvent.click(await screen.findByRole("button", { name: "Probar conexión de Correo" }));
    expect(await screen.findByText("Activo")).toBeTruthy();
  });

  it("a failed test shows its own text, never the server reason", async () => {
    mount("owner", false);
    await userEvent.click(await screen.findByRole("button", { name: "Probar conexión de Correo" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Correo no respondió a la prueba.");
    expect(screen.queryByText(/internal adapter reason/)).toBeNull();
  });

  it("only the Owner can test", async () => {
    mount("developer");
    await screen.findByRole("article", { name: "Correo" });
    expect(screen.queryByRole("button", { name: /Probar conexión/ })).toBeNull();
    expect(screen.getByText("Probar una conexión requiere rol Owner.")).toBeTruthy();
  });
});
