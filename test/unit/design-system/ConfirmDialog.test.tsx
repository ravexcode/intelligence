import { render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "@/design-system";

function setup(extra: { loading?: boolean } = {}) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(
    <ConfirmDialog
      open
      title="¿Eliminar el proyecto Atlas?"
      consequence="Se perderán sus issues, workflows y revisiones. Esta acción no se puede deshacer."
      confirmLabel="Eliminar proyecto"
      onConfirm={onConfirm}
      onCancel={onCancel}
      {...extra}
    />,
  );
  return { onConfirm, onCancel };
}

describe("ConfirmDialog", () => {
  it("es un alertdialog con título, explica qué se pierde y enfoca Cancelar", () => {
    setup();
    const dialog = screen.getByRole("alertdialog", { name: "¿Eliminar el proyecto Atlas?" });
    const descId = dialog.getAttribute("aria-describedby");
    expect(descId).toBeTruthy();
    expect(document.getElementById(descId as string)?.textContent).toContain("no se puede deshacer");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancelar" }));
  });

  it("el botón de confirmación repite la acción y llama a onConfirm", async () => {
    const user = userEvent.setup();
    const { onConfirm, onCancel } = setup();
    await user.click(screen.getByRole("button", { name: "Eliminar proyecto" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("Escape y Cancelar llaman a onCancel", async () => {
    const user = userEvent.setup();
    const { onCancel } = setup();
    await user.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it("mientras confirma, el botón queda ocupado y Escape no cancela", async () => {
    const user = userEvent.setup();
    const { onCancel } = setup({ loading: true });
    const confirm = screen.getByRole("button", { name: "Eliminar proyecto" });
    expect(confirm.getAttribute("aria-busy")).toBe("true");
    await user.keyboard("{Escape}");
    expect(onCancel).not.toHaveBeenCalled();
  });
});
