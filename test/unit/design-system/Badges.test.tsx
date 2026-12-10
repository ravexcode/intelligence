import { render, screen } from "@testing-library/preact";
import { describe, expect, it } from "vitest";
import { EmptyState, ErrorBlock, Logo, OriginChip, StatusBadge, resolveStatus } from "@/design-system";

describe("StatusBadge", () => {
  it("muestra texto en español y distingue tonos por forma", () => {
    const { container } = render(
      <>
        <StatusBadge kind="issue" status="in_review" />
        <StatusBadge kind="review" status="changes_requested" />
        <StatusBadge kind="workflow" status="completed" conclusion="failure" />
      </>,
    );
    expect(screen.getByText("En revisión")).toBeTruthy();
    expect(screen.getByText("Cambios solicitados")).toBeTruthy();
    expect(screen.getByText("Fallido")).toBeTruthy();
    expect(container.querySelectorAll("svg[aria-hidden='true']").length).toBe(3);
  });

  it("cubre todos los estados del contrato", () => {
    for (const s of ["open", "in_review", "ready", "closed"] as const) {
      expect(resolveStatus({ kind: "issue", status: s }).label).not.toBe("Desconocido");
    }
    for (const s of ["requested", "queued", "in_progress", "completed"] as const) {
      expect(resolveStatus({ kind: "workflow", status: s }).label).not.toBe("Desconocido");
    }
    for (const s of ["pending", "approved", "changes_requested"] as const) {
      expect(resolveStatus({ kind: "review", status: s }).label).not.toBe("Desconocido");
    }
    expect(resolveStatus({ kind: "workflow", status: "completed", conclusion: "success" }).tone).toBe("success");
  });
});

describe("OriginChip", () => {
  it("mapea las superficies del backend", () => {
    render(
      <>
        <OriginChip origin="api" />
        <OriginChip origin="zed" />
        <OriginChip origin="mcp" />
        <OriginChip origin="agent" />
      </>,
    );
    for (const name of ["Web", "Zed", "MCP", "Agente"]) {
      expect(screen.getByText((_, el) => el?.textContent === `Origen: ${name}` && el.classList.contains("ds-origin"))).toBeTruthy();
    }
  });
});

describe("Logo", () => {
  it("fuerza el tamaño mínimo de 48px y tiene nombre accesible", () => {
    render(<Logo size={16} mode="crimson" />);
    const img = screen.getByRole("img", { name: "Intelligence by Ravexcode" });
    expect(img.getAttribute("width")).toBe("48");
    expect(img.getAttribute("data-mode")).toBe("crimson");
  });
});

describe("EmptyState y ErrorBlock", () => {
  it("EmptyState muestra frase y acción", () => {
    render(<EmptyState message="Aún no hay issues en este proyecto." action={<a href="/new">Crear issue</a>} />);
    expect(screen.getByText("Aún no hay issues en este proyecto.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Crear issue" })).toBeTruthy();
  });

  it("ErrorBlock anuncia el error, muestra la referencia en Mono y permite reintentar", () => {
    let retried = 0;
    render(
      <ErrorBlock title="No se pudieron cargar los issues" message="Inténtalo de nuevo en unos segundos." requestId="req_0001" onRetry={() => retried++} />,
    );
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByText("req_0001").className).toContain("ds-mono");
    screen.getByRole("button", { name: "Reintentar" }).click();
    expect(retried).toBe(1);
  });
});
