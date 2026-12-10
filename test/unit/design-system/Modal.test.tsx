import { fireEvent, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { useState } from "preact/hooks";
import { describe, expect, it } from "vitest";
import { Button, Modal } from "@/design-system";

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Abrir ajustes</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Ajustes del proyecto" description="Cambia el nombre del proyecto.">
        <input aria-label="Nombre" />
      </Modal>
    </>
  );
}

describe("Modal", () => {
  it("abre con nombre accesible, enfoca dentro y Escape cierra devolviendo el foco", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const trigger = screen.getByRole("button", { name: "Abrir ajustes" });
    await user.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Ajustes del proyecto" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect((dialog as HTMLDialogElement).open).toBe(true);
    expect(dialog.contains(document.activeElement)).toBe(true);

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("el botón Cerrar cierra el modal", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const trigger = screen.getByRole("button", { name: "Abrir ajustes" });
    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("el evento cancel nativo se convierte en onClose", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Abrir ajustes" }));
    const dialog = screen.getByRole("dialog");
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
