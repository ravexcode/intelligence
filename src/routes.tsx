import { signal } from "@preact/signals";
import type { ComponentType } from "preact";
import Router, { type RouterOnChangeArgs } from "preact-router";
import { RequireSession } from "@/core";
import { EmptyState } from "@/design-system";
import { focusHeadingOnLoad } from "@/layout/focus-heading";
import { ProtectedLayout, ViewFallback } from "@/layout/ProtectedLayout";
import { lazyView } from "@/shared";

const fb = () => <ViewFallback />;

// Every domain view is its own chunk. Each module exports a named `<Name>View`.
const LoginView = lazyView(() => import("@/auth/LoginView"), "LoginView", fb);
const CallbackView = lazyView(() => import("@/auth/CallbackView"), "CallbackView", fb);
const OnboardingView = lazyView(() => import("@/onboarding/OnboardingView"), "OnboardingView", fb);
const ProjectsView = lazyView(() => import("@/projects/ProjectsView"), "ProjectsView", fb);
const ProjectView = lazyView(() => import("@/projects/ProjectView"), "ProjectView", fb);
const IssuesView = lazyView(() => import("@/issues/IssuesView"), "IssuesView", fb);
const IssueView = lazyView(() => import("@/issues/IssueView"), "IssueView", fb);
const WorkflowsView = lazyView(() => import("@/workflows/WorkflowsView"), "WorkflowsView", fb);
const RunView = lazyView(() => import("@/workflows/RunView"), "RunView", fb);
const ReviewsView = lazyView(() => import("@/reviews/ReviewsView"), "ReviewsView", fb);
const ReviewView = lazyView(() => import("@/reviews/ReviewView"), "ReviewView", fb);
const ServicesView = lazyView(() => import("@/services/ServicesView"), "ServicesView", fb);
const ActivityView = lazyView(() => import("@/activity/ActivityView"), "ActivityView", fb);
const SettingsView = lazyView(() => import("@/settings/SettingsView"), "SettingsView", fb);

/** Current URL path, kept in sync by the router. */
export const currentPath = signal(typeof location === "undefined" ? "/" : location.pathname);

type RouteProps = { path?: string; default?: boolean; [param: string]: unknown };

/** Wraps a view with the session guard and the app shell. Route params pass through as props. */
function protectedRoute(View: ComponentType<any>) {
  return function Protected(props: RouteProps) {
    return (
      <RequireSession fallback={fb}>
        <ProtectedLayout path={currentPath.value}>
          <View {...props} />
        </ProtectedLayout>
      </RequireSession>
    );
  };
}

const P = {
  Onboarding: protectedRoute(OnboardingView),
  Projects: protectedRoute(ProjectsView),
  Project: protectedRoute(ProjectView),
  Issues: protectedRoute(IssuesView),
  Issue: protectedRoute(IssueView),
  Workflows: protectedRoute(WorkflowsView),
  Run: protectedRoute(RunView),
  Reviews: protectedRoute(ReviewsView),
  Review: protectedRoute(ReviewView),
  Services: protectedRoute(ServicesView),
  Activity: protectedRoute(ActivityView),
  Settings: protectedRoute(SettingsView),
};

function Redirect({ to }: { to: string; path?: string }) {
  if (typeof location !== "undefined") location.replace(to);
  return null;
}

function NotFound(_props: RouteProps) {
  return (
    <main id="main">
      <h1>Página no encontrada</h1>
      <EmptyState message="La dirección no existe o ya no está disponible." action={<a href="/projects">Ir a proyectos</a>} />
    </main>
  );
}

function onChange(e: RouterOnChangeArgs) {
  const path = e.url.split("?")[0] ?? "/";
  // Filters live in the query string: changing one must not steal focus from its control.
  if (path === currentPath.peek() && e.previous) return;
  currentPath.value = path;
  // The first page load keeps the browser's own focus order.
  if (e.previous) focusHeadingOnLoad();
}

/** Root routes. Params (`id`, `issueId`, `runId`, `reviewId`) arrive as view props. */
export function AppRoutes() {
  return (
    <Router onChange={onChange}>
      <Redirect path="/" to="/projects" />
      <LoginView path="/login" />
      <CallbackView path="/auth/callback" />
      <P.Onboarding path="/onboarding" />
      <P.Projects path="/projects" />
      <P.Project path="/projects/:id" />
      <P.Issues path="/projects/:id/issues" />
      <P.Issue path="/projects/:id/issues/:issueId" />
      <P.Workflows path="/projects/:id/workflows" />
      <P.Run path="/projects/:id/workflows/:runId" />
      <P.Reviews path="/projects/:id/reviews" />
      <P.Review path="/projects/:id/reviews/:reviewId" />
      <P.Services path="/projects/:id/services" />
      <P.Activity path="/projects/:id/activity" />
      <P.Settings path="/settings" />
      <NotFound default />
    </Router>
  );
}
