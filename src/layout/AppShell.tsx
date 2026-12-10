import type { ComponentChildren } from "preact";
import { Logo } from "@/assets/logo/Logo";
import "@/layout/layout.css";

export interface NavItem {
  href: string;
  /** Texto visible: Proyectos, Issues, Workflows, Revisiones, Servicios, Actividad, Ajustes. */
  label: string;
}

export interface AppShellProps {
  /** Navegación principal. La construye quien conoce el proyecto activo. */
  navItems: NavItem[];
  /** Ruta actual; marca el elemento activo con aria-current="page". */
  activePath: string;
  /** Destino del logo. */
  homeHref?: string;
  /** Hueco para el selector de organización. */
  orgSwitcher?: ComponentChildren;
  /** Hueco para el menú de usuario. */
  userMenu?: ComponentChildren;
  children: ComponentChildren;
}

/** Etiquetas de la navegación principal en su orden canónico. */
export const PRIMARY_NAV_LABELS = [
  "Proyectos",
  "Issues",
  "Workflows",
  "Revisiones",
  "Servicios",
  "Actividad",
  "Ajustes",
] as const;

export function isActivePath(href: string, activePath: string): boolean {
  const path = activePath.split(/[?#]/)[0] ?? "";
  if (href === "/") return path === "/";
  return path === href || path.startsWith(`${href}/`);
}

/** Elige el elemento más específico que coincide con la ruta actual. */
function activeHref(items: NavItem[], activePath: string): string | undefined {
  return items
    .filter((item) => isActivePath(item.href, activePath))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

/** Marco de la app: saltar al contenido, cabecera compacta con logo, navegación y `<main id="main">`. */
export function AppShell({ navItems, activePath, homeHref = "/projects", orgSwitcher, userMenu, children }: AppShellProps) {
  const current = activeHref(navItems, activePath);
  return (
    <div class="ds-shell">
      <a class="ds-skip-link" href="#main">
        Saltar al contenido
      </a>
      <header class="ds-shell__header">
        <div class="ds-shell__bar">
          <a class="ds-shell__brand" href={homeHref} aria-label="Intelligence, inicio">
            <Logo mode="graphite" size={48} decorative />
            <span class="ds-shell__wordmark" aria-hidden="true">
              Intelligence
            </span>
          </a>
          {orgSwitcher && <div class="ds-shell__org">{orgSwitcher}</div>}
          {userMenu && <div class="ds-shell__user">{userMenu}</div>}
        </div>
        <nav class="ds-shell__nav" aria-label="Principal">
          <ul class="ds-shell__nav-list">
            {navItems.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  class="ds-shell__nav-link"
                  aria-current={item.href === current ? "page" : undefined}
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main id="main" class="ds-shell__main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
