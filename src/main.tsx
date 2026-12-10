import { render } from "preact";
import { App } from "./app";
import { ConfigError, readConfig } from "./config";

const root = document.getElementById("app");
if (!root) throw new Error("Root element #app not found");

try {
  const config = readConfig();
  if (import.meta.env.DEV && config.useMocks) {
    const { installMocks } = await import("./mocks");
    installMocks();
  }
  render(<App />, root);
} catch (err) {
  if (err instanceof ConfigError) {
    render(
      <div role="alert" style={{ padding: "32px", fontFamily: "system-ui", color: "#F3F1EC", background: "#010101", minHeight: "100vh" }}>
        <h1>Configuración incompleta</h1>
        <p>{err.message}</p>
      </div>,
      root,
    );
  } else {
    throw err;
  }
}
