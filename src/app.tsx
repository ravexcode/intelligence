import "@/design-system";
import { SiteLayout } from "@/layout/SiteLayout";
import { SiteRoutes } from "@/routes";
import { PageBoundary } from "@/shared/PageBoundary";

export function App() {
  return (
    <SiteLayout>
      <PageBoundary>
        <SiteRoutes />
      </PageBoundary>
    </SiteLayout>
  );
}
