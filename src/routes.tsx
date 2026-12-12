import { signal } from "@preact/signals";
import Router, { type RouterOnChangeArgs } from "preact-router";
import { focusHeadingOnLoad } from "@/layout/focus-heading";
import { metaFor, normalizePath } from "@/pages/meta";
import { lazyView } from "@/shared/lazyView";

const loading = () => (
  <p class="site-loading" role="status">
    Cargando…
  </p>
);

// Every page is its own chunk.
const HomePage = lazyView(() => import("@/pages/home/HomePage"), "HomePage", loading);
const ProductPage = lazyView(() => import("@/pages/producto/ProductPage"), "ProductPage", loading);
const RoadmapPage = lazyView(() => import("@/pages/roadmap/RoadmapPage"), "RoadmapPage", loading);
const EarlyAccessPage = lazyView(() => import("@/pages/acceso-anticipado/EarlyAccessPage"), "EarlyAccessPage", loading);
const PrivacyPage = lazyView(() => import("@/pages/legal/PrivacyPage"), "PrivacyPage", loading);
const TermsPage = lazyView(() => import("@/pages/legal/TermsPage"), "TermsPage", loading);
const NotFoundPage = lazyView(() => import("@/pages/NotFoundPage"), "NotFoundPage", loading);

/** Current page path, kept in sync by the router. */
export const currentPath = signal(typeof location === "undefined" ? "/" : normalizePath(location.pathname));

/** Back and forward keep the scroll position the browser restores. */
let fromHistory = false;
if (typeof addEventListener === "function") addEventListener("popstate", () => (fromHistory = true), true);

function onChange({ url, previous }: RouterOnChangeArgs) {
  const path = normalizePath(url);
  const meta = metaFor(path);
  document.title = meta.title;
  document.querySelector('meta[name="description"]')?.setAttribute("content", meta.description);
  const changed = path !== currentPath.peek();
  currentPath.value = path;
  // The first page load keeps the browser's own focus and scroll.
  if (previous && changed) {
    if (!fromHistory) scrollTo(0, 0);
    focusHeadingOnLoad();
  }
  fromHistory = false;
}

export function SiteRoutes() {
  return (
    <Router onChange={onChange}>
      <HomePage path="/" />
      <ProductPage path="/producto" />
      <RoadmapPage path="/roadmap" />
      <EarlyAccessPage path="/acceso-anticipado" />
      <PrivacyPage path="/privacidad" />
      <TermsPage path="/terminos" />
      <NotFoundPage default />
    </Router>
  );
}
