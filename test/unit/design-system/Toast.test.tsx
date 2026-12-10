import { act, render, screen, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider, clearToasts, showToast, useToast } from "@/design-system";

afterEach(() => {
  act(() => clearToasts());
  vi.useRealTimers();
});

describe("Toast", () => {
  it("anuncia confirmaciones en una región role=status", () => {
    render(<ToastProvider />);
    const status = screen.getByRole("status");
    expect(status.getAttribute("aria-live")).toBe("polite");
    act(() => {
      showToast("Issue creado.");
    });
    expect(within(status).getByText("Issue creado.")).toBeTruthy();
  });

  it("anuncia errores en role=alert y no se cierran solos", () => {
    vi.useFakeTimers();
    render(<ToastProvider />);
    act(() => {
      showToast("No se pudo guardar.", { kind: "error" });
    });
    const alert = screen.getByRole("alert");
    expect(within(alert).getByText("No se pudo guardar.")).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(within(alert).queryByText("No se pudo guardar.")).toBeTruthy();
  });

  it("las confirmaciones se cierran solas tras su duración", () => {
    vi.useFakeTimers();
    render(<ToastProvider />);
    act(() => {
      showToast("Guardado.", { duration: 1000 });
    });
    expect(screen.queryByText("Guardado.")).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByText("Guardado.")).toBeNull();
  });

  it("useToast muestra y el botón Cerrar aviso descarta", async () => {
    const user = userEvent.setup();
    function Trigger() {
      const toast = useToast();
      return (
        <button type="button" onClick={() => toast.show("Repositorio conectado.")}>
          Conectar
        </button>
      );
    }
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Conectar" }));
    expect(screen.getByText("Repositorio conectado.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cerrar aviso" }));
    expect(screen.queryByText("Repositorio conectado.")).toBeNull();
  });
});
