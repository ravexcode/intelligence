import { render } from "preact";
import { App } from "./app";
import { readConfig } from "./config";

const root = document.getElementById("app");
if (!root) throw new Error("Root element #app not found");

if (import.meta.env.DEV && readConfig().useMocks) {
  const { installMocks } = await import("./mocks");
  installMocks();
}
render(<App />, root);
