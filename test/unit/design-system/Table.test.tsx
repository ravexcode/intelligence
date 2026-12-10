import { fireEvent, render, screen, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { useState } from "preact/hooks";
import { describe, expect, it, vi } from "vitest";
import { Table, type TableColumn, type TableSort } from "@/design-system";

interface Row {
  id: string;
  name: string;
  runs: number;
}

const rows: Row[] = [
  { id: "r1", name: "atlas-api", runs: 12 },
  { id: "r2", name: "atlas-web", runs: 3 },
  { id: "r3", name: "atlas-docs", runs: 7 },
];

const columns: TableColumn<Row>[] = [
  { key: "name", header: "Repositorio", sortable: true, rowHeader: true },
  { key: "runs", header: "Runs", numeric: true, sortable: true },
];

function Sortable() {
  const [sort, setSort] = useState<TableSort | null>({ key: "name", direction: "ascending" });
  return <Table caption="Repositorios" columns={columns} rows={rows} getRowKey={(r) => r.id} sort={sort} onSortChange={setSort} />;
}

describe("Table", () => {
  it("tiene caption, cabeceras con scope y aria-sort en la columna ordenada", () => {
    render(<Sortable />);
    const table = screen.getByRole("table", { name: "Repositorios" });
    const headers = within(table).getAllByRole("columnheader");
    expect(headers[0]?.getAttribute("scope")).toBe("col");
    expect(headers[0]?.getAttribute("aria-sort")).toBe("ascending");
    expect(headers[1]?.getAttribute("aria-sort")).toBe("none");
  });

  it("los botones de orden alternan aria-sort", async () => {
    const user = userEvent.setup();
    render(<Sortable />);
    await user.click(screen.getByRole("button", { name: "Repositorio" }));
    expect(screen.getAllByRole("columnheader")[0]?.getAttribute("aria-sort")).toBe("descending");
    await user.click(screen.getByRole("button", { name: "Runs" }));
    const headers = screen.getAllByRole("columnheader");
    expect(headers[0]?.getAttribute("aria-sort")).toBe("none");
    expect(headers[1]?.getAttribute("aria-sort")).toBe("ascending");
  });

  it("las cifras van en Mono alineadas a la derecha", () => {
    render(<Sortable />);
    const cell = screen.getByText("12");
    expect(cell.className).toContain("ds-mono");
    expect(cell.className).toContain("ds-table__cell--numeric");
  });

  it("navega filas con flechas y activa con Enter", () => {
    const onRowActivate = vi.fn();
    render(
      <Table caption="Repositorios" columns={columns} rows={rows} getRowKey={(r) => r.id} keyboardNavigation onRowActivate={onRowActivate} />,
    );
    const bodyRows = screen.getAllByRole("row").slice(1);
    expect(bodyRows.map((r) => r.tabIndex)).toEqual([0, -1, -1]);
    bodyRows[0]?.focus();
    fireEvent.keyDown(bodyRows[0] as HTMLElement, { key: "ArrowDown" });
    expect(document.activeElement).toBe(bodyRows[1]);
    fireEvent.keyDown(bodyRows[1] as HTMLElement, { key: "End" });
    expect(document.activeElement).toBe(bodyRows[2]);
    fireEvent.keyDown(bodyRows[2] as HTMLElement, { key: "Enter" });
    expect(onRowActivate).toHaveBeenCalledWith(rows[2]);
  });

  it("Espacio alterna la selección en modo grid", () => {
    const onToggleRow = vi.fn();
    render(
      <Table
        caption="Repositorios"
        columns={columns}
        rows={rows}
        getRowKey={(r) => r.id}
        selectedKeys={new Set(["r2"])}
        onToggleRow={onToggleRow}
      />,
    );
    expect(screen.getByRole("grid", { name: "Repositorios" }).getAttribute("aria-multiselectable")).toBe("true");
    const bodyRows = screen.getAllByRole("row").slice(1);
    expect(bodyRows[1]?.getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(bodyRows[0] as HTMLElement, { key: " " });
    expect(onToggleRow).toHaveBeenCalledWith(rows[0]);
  });
});
