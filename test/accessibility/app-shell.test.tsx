import { render, screen, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AppShell, PRIMARY_NAV_LABELS, type NavItem } from "@/layout/AppShell";

const nav: NavItem[] = [
  { href: "/projects", label: "Proyectos" },
  { href: "/projects/p1/issues", label: "Issues" },
  { href: "/projects/p1/workflows", label: "Workflows" },
  { href: "/projects/p1/reviews", label: "Revisiones" },
  { href: "/projects/p1/services", label: "Servicios" },
  { href: "/projects/p1/activity", label: "Actividad" },
  { href: "/settings", label: "Ajustes" },
];

function renderShell(activePath = "/projects/p1/issues/i9") {
  return render(
    <AppShell navItems={nav} activePath={activePath} orgSwitcher={<button type="button">Organización Demo</button>} userMenu={<button type="button">Cuenta</button>}>
      <h1>Issues</h1>
    </AppShell>,
  );
}

describe("AppShell", () => {
  it("tiene landmarks: banner, navegación principal y un único main", () => {
    renderShell();
    expect(screen.getByRole("banner")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Principal" })).toBeTruthy();
    const mains = screen.getAllByRole("main");
    expect(mains).toHaveLength(1);
    expect(mains[0]?.id).toBe("main");
    expect(within(mains[0] as HTMLElement).getByRole("heading", { level: 1, name: "Issues" })).toBeTruthy();
  });

  it("el primer Tab llega al enlace Saltar al contenido que apunta a #main", async () => {
    const user = userEvent.setup();
    renderShell();
    await user.tab();
    const skip = screen.getByRole("link", { name: "Saltar al contenido" });
    expect(document.activeElement).toBe(skip);
    expect(skip.getAttribute("href")).toBe("#main");
  });

  it("marca con aria-current el elemento más específico de la ruta", () => {
    renderShell();
    const navEl = screen.getByRole("navigation", { name: "Principal" });
    const current = within(navEl)
      .getAllByRole("link")
      .filter((a) => a.getAttribute("aria-current") === "page");
    expect(current.map((a) => a.textContent)).toEqual(["Issues"]);
  });

  it("muestra las siete secciones en el orden canónico y los huecos de org y usuario", () => {
    renderShell("/settings");
    const labels = within(screen.getByRole("navigation", { name: "Principal" }))
      .getAllByRole("link")
      .map((a) => a.textContent);
    expect(labels).toEqual([...PRIMARY_NAV_LABELS]);
    expect(screen.getByRole("button", { name: "Organización Demo" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cuenta" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Intelligence, inicio" })).toBeTruthy();
  });
});
