import type { ComponentChildren } from "preact";
import { Logo } from "@/assets/logo/Logo";
import { Button } from "@/design-system";
import { currentPath } from "@/routes";
import "@/layout/layout.css";

export const CTA = { href: "/acceso-anticipado", label: "Registrar interés" } as const;

const NAV = [
  { href: "/producto", label: "Producto" },
  { href: "/roadmap", label: "Roadmap" },
];

const LEGAL = [
  { href: "/privacidad", label: "Privacidad" },
  { href: "/terminos", label: "Términos" },
];

function Links({ items }: { items: { href: string; label: string }[] }) {
  return (
    <ul class="site-links">
      {items.map(({ href, label }) => (
        <li key={href}>
          <a href={href} aria-current={currentPath.value === href ? "page" : undefined}>
            {label}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function SiteLayout({ children }: { children: ComponentChildren }) {
  return (
    <div class="site">
      <a class="ds-skip-link" href="#main">
        Saltar al contenido
      </a>
      <header class="site-header">
        <div class="site-header__bar">
          <a class="site-brand" href="/" aria-label="Intelligence, inicio">
            <Logo size={48} decorative />
            <span aria-hidden="true">Intelligence</span>
          </a>
          <nav aria-label="Principal">
            <Links items={NAV} />
          </nav>
          {currentPath.value !== CTA.href && (
            <Button href={CTA.href} class="site-header__cta">
              {CTA.label}
            </Button>
          )}
        </div>
      </header>
      <main id="main" class="site-main" tabIndex={-1}>
        {children}
      </main>
      <footer class="site-footer">
        <p>Intelligence by Ravexcode. Proyecto en construcción.</p>
        <nav aria-label="Legal">
          <Links items={LEGAL} />
        </nav>
      </footer>
    </div>
  );
}
