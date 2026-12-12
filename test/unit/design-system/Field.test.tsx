import { render, screen } from "@testing-library/preact";
import { describe, expect, it } from "vitest";
import { Input } from "@/design-system";

function describedText(el: HTMLElement): string {
  const ids = (el.getAttribute("aria-describedby") ?? "").split(" ").filter(Boolean);
  return ids.map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
}

describe("Field y controles", () => {
  it("Input tiene etiqueta visible asociada y sin error no está inválido", () => {
    render(<Input label="Título" name="title" />);
    const input = screen.getByRole("textbox", { name: "Título" });
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    expect(input.hasAttribute("aria-describedby")).toBe(false);
  });

  it("Input con error enlaza el mensaje por aria-describedby y marca aria-invalid", () => {
    render(<Input label="Título" hint="Máximo 200 caracteres." error="El título es obligatorio." required />);
    const input = screen.getByRole("textbox", { name: /Título/ });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.hasAttribute("required")).toBe(true);
    const text = describedText(input);
    expect(text).toContain("El título es obligatorio.");
    expect(text).toContain("Máximo 200 caracteres.");
  });

  it("ids generados son únicos entre campos", () => {
    render(
      <>
        <Input label="Uno" error="Error uno" />
        <Input label="Dos" error="Error dos" />
      </>,
    );
    const uno = screen.getByRole("textbox", { name: "Uno" });
    const dos = screen.getByRole("textbox", { name: "Dos" });
    expect(uno.id).not.toBe(dos.id);
    expect(describedText(uno)).toBe("Error uno");
    expect(describedText(dos)).toBe("Error dos");
  });
});
