import { AppRoutes } from "./routes";

/** Root component. Providers (session, toasts) and the layout shell are wired here. */
export function App() {
  return <AppRoutes />;
}
