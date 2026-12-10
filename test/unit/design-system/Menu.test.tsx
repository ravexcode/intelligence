import { render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Menu } from "@/design-system";

describe("Menu", () => {
  it("abre con teclado, mueve con flechas, selecciona y devuelve el foco", async () => {
    const user = userEvent.setup();
    const onArchive = vi.fn();
    render(
      <Menu
        label="Acciones"
        items={[
          { id: "edit", label: "Editar", onSelect: vi.fn() },
          { id: "dup", label: "Duplicar", onSelect: vi.fn(), disabled: true },
          { id: "archive", label: "Archivar", onSelect: onArchive, destructive: true },
        ]}
      />,
    );
    const button = screen.getByRole("button", { name: "Acciones" });
    expect(button.getAttribute("aria-haspopup")).toBe("menu");
    expect(button.getAttribute("aria-expanded")).toBe("false");

    button.focus();
    await user.keyboard("{ArrowDown}");
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("menu")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Editar" }));

    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Archivar" }));

    await user.keyboard("{Enter}");
    expect(onArchive).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("Escape cierra y devuelve el foco al botón", async () => {
    const user = userEvent.setup();
    render(<Menu label="Acciones" items={[{ id: "a", label: "Editar", onSelect: vi.fn() }]} />);
    const button = screen.getByRole("button", { name: "Acciones" });
    await user.click(button);
    expect(screen.getByRole("menu")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button);
  });
});
