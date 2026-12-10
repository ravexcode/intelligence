import "@/design-system";
import { SessionProvider } from "@/core";
import { ToastProvider } from "@/design-system";
import { AppRoutes } from "@/routes";

/** Root component: session, toasts and routes. */
export function App() {
  return (
    <SessionProvider>
      <ToastProvider>
        <AppRoutes />
      </ToastProvider>
    </SessionProvider>
  );
}
