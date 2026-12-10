import type { ComponentChildren } from "preact";
import { activeOrg, availableOrgs, navigate, setActiveOrg, useSession } from "@/core";
import { Menu, Skeleton } from "@/design-system";
import { AppShell, type NavItem } from "@/layout/AppShell";

/** Extracts the project id from `/projects/:id/...`, or null outside a project. */
export function projectIdFrom(path: string): string | null {
  const m = /^\/projects\/([^/?#]+)/.exec(path);
  return m?.[1] ?? null;
}

export function navItemsFor(path: string): NavItem[] {
  const id = projectIdFrom(path);
  const items: NavItem[] = [{ href: "/projects", label: "Proyectos" }];
  if (id) {
    const base = `/projects/${encodeURIComponent(id)}`;
    items.push(
      { href: `${base}/issues`, label: "Issues" },
      { href: `${base}/workflows`, label: "Workflows" },
      { href: `${base}/reviews`, label: "Revisiones" },
      { href: `${base}/services`, label: "Servicios" },
      { href: `${base}/activity`, label: "Actividad" },
    );
  }
  items.push({ href: "/settings", label: "Ajustes" });
  return items;
}

function OrgSwitcher() {
  const orgs = availableOrgs.value;
  const current = activeOrg.value;
  if (orgs.length <= 1) return current ? <span class="eyebrow">{current.name}</span> : null;
  return (
    <Menu
      label={current?.name ?? "Organización"}
      ariaLabel="Cambiar de organización"
      items={orgs.map((o) => ({ id: o.id, label: o.name, onSelect: () => setActiveOrg(o) }))}
    />
  );
}

function UserMenu() {
  const { me, logout } = useSession();
  return (
    <Menu
      align="end"
      label={me?.githubLogin ?? "Cuenta"}
      ariaLabel="Menú de cuenta"
      items={[
        { id: "settings", label: "Ajustes", onSelect: () => navigate("/settings") },
        { id: "logout", label: "Cerrar sesión", onSelect: () => void logout() },
      ]}
    />
  );
}

/** Session-aware shell for every protected route. */
export function ProtectedLayout({ path, children }: { path: string; children: ComponentChildren }) {
  return (
    <AppShell navItems={navItemsFor(path)} activePath={path} orgSwitcher={<OrgSwitcher />} userMenu={<UserMenu />}>
      {children}
    </AppShell>
  );
}

export function ViewFallback() {
  return (
    <div aria-busy="true">
      <Skeleton shape="block" height="3rem" />
      <Skeleton shape="row" count={6} />
    </div>
  );
}
