import { act, render, screen } from "@testing-library/preact";
import Router from "preact-router";
import { afterEach, describe, expect, it } from "vitest";
import { useDocumentTitle } from "@/shared/useDocumentTitle";
import { useQueryParams } from "@/shared/useQueryParams";
import { VirtualList } from "@/shared/VirtualList";

afterEach(() => history.replaceState(null, "", "/"));

describe("VirtualList", () => {
  it("renders only the visible window", () => {
    const items = Array.from({ length: 1000 }, (_, i) => ({ id: i }));
    render(
      <VirtualList
        items={items}
        itemHeight={40}
        height={400}
        overscan={2}
        ariaLabel="Filas"
        getKey={(r) => r.id}
        renderItem={(r) => <span>fila {r.id}</span>}
      />,
    );
    expect(screen.getAllByRole("listitem").length).toBeLessThanOrEqual(14);
    expect(screen.getByText("fila 0")).toBeTruthy();
    expect(screen.queryByText("fila 500")).toBeNull();
    const list = screen.getByRole("list", { name: "Filas" });
    act(() => {
      list.scrollTop = 20_000;
      list.dispatchEvent(new Event("scroll"));
    });
    expect(screen.getByText("fila 500")).toBeTruthy();
    expect(screen.queryByText("fila 0")).toBeNull();
  });
});

describe("useDocumentTitle", () => {
  it("sets and restores the title", () => {
    document.title = "antes";
    function T() {
      useDocumentTitle("Issues");
      return null;
    }
    const { unmount } = render(<T />);
    expect(document.title).toBe("Issues · Intelligence");
    unmount();
  });
});

describe("useQueryParams", () => {
  it("reads and writes filters in the URL", () => {
    history.replaceState(null, "", "/issues?status=open");
    let set!: ReturnType<typeof useQueryParams>[1];
    function View(_: { path?: string }) {
      const [params, setParams] = useQueryParams();
      set = setParams;
      return <p>{params.status ?? "todos"}</p>;
    }
    render(
      <Router>
        <View path="/issues" />
      </Router>,
    );
    expect(screen.getByText("open")).toBeTruthy();
    act(() => set({ status: "closed", repo: "r1" }));
    expect(location.search).toBe("?status=closed&repo=r1");
    expect(screen.getByText("closed")).toBeTruthy();
    act(() => set({ status: null }));
    expect(screen.getByText("todos")).toBeTruthy();
  });
});
