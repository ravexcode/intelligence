import { fireEvent, render, screen } from "@testing-library/preact";
import { describe, expect, it, vi } from "vitest";
import { Button } from "@/design-system";

describe("Button", () => {
  it("renderiza un botón type=button con su variante", () => {
    render(<Button variant="primary">Crear issue</Button>);
    const btn = screen.getByRole("button", { name: "Crear issue" });
    expect(btn.getAttribute("type")).toBe("button");
    expect(btn.className).toContain("ds-button--primary");
  });

  it("llama a onClick y respeta disabled", () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Guardar</Button>);
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <Button onClick={onClick} disabled>
        Guardar
      </Button>,
    );
    const btn = screen.getByRole("button", { name: "Guardar" }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("en carga marca aria-busy y bloquea el doble envío", () => {
    const onClick = vi.fn();
    render(
      <Button variant="primary" loading onClick={onClick}>
        Enviar
      </Button>,
    );
    const btn = screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement;
    expect(btn.getAttribute("aria-busy")).toBe("true");
    expect(btn.disabled).toBe(true);
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("con href renderiza un enlace", () => {
    render(<Button href="/projects">Ver proyectos</Button>);
    const link = screen.getByRole("link", { name: "Ver proyectos" });
    expect(link.tagName).toBe("A");
    expect(link.getAttribute("href")).toBe("/projects");
  });

  it("un enlace deshabilitado pierde el destino y lo anuncia", () => {
    render(
      <Button href="/projects" disabled>
        Ver proyectos
      </Button>,
    );
    const link = screen.getByRole("link", { name: "Ver proyectos" });
    expect(link.hasAttribute("href")).toBe(false);
    expect(link.getAttribute("aria-disabled")).toBe("true");
  });

  it("acepta type=submit", () => {
    render(<Button type="submit">Enviar</Button>);
    expect(screen.getByRole("button", { name: "Enviar" }).getAttribute("type")).toBe("submit");
  });
});
