/**
 * Title and description of every public page. The router uses it in the
 * browser and the build (vite.config.ts) writes one HTML file per page with it,
 * so crawlers and link previews get the right text without running scripts.
 */
export const SITE_NAME = "Intelligence by Ravexcode";

export interface PageMeta {
  title: string;
  description: string;
}

export const PAGES = {
  "/": {
    title: `${SITE_NAME}: desarrollar aplicaciones con IA, en equipo`,
    description:
      "Intelligence es un proyecto en construcción para equipos que desarrollan aplicaciones con IA. Conoce la idea y registra tu interés.",
  },
  "/producto": {
    title: `Producto · ${SITE_NAME}`,
    description: "La idea detrás de Intelligence: Website, App e Integraciones sobre una sola API. Todavía no está disponible.",
  },
  "/roadmap": {
    title: `Roadmap · ${SITE_NAME}`,
    description: "El orden en que estamos construyendo Intelligence y el estado real de cada parte.",
  },
  "/acceso-anticipado": {
    title: `Acceso anticipado · ${SITE_NAME}`,
    description: "Registra tu interés en Intelligence. Solo pedimos tu correo.",
  },
  "/privacidad": {
    title: `Privacidad · ${SITE_NAME}`,
    description: "Qué datos trata el sitio de Intelligence y cuáles no.",
  },
  "/terminos": {
    title: `Términos · ${SITE_NAME}`,
    description: "Condiciones de uso del sitio público de Intelligence.",
  },
} as const satisfies Record<string, PageMeta>;

export type PagePath = keyof typeof PAGES;

export const NOT_FOUND: PageMeta = {
  title: `Página no encontrada · ${SITE_NAME}`,
  description: "Esta dirección no existe en el sitio de Intelligence.",
};

/** "/producto/" and "/producto" are the same page. */
export function normalizePath(path: string): string {
  return (path.split(/[?#]/)[0] ?? "").replace(/\/+$/, "") || "/";
}

export function metaFor(path: string): PageMeta {
  return (PAGES as Record<string, PageMeta>)[normalizePath(path)] ?? NOT_FOUND;
}
