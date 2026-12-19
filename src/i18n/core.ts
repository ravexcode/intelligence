/** Locale helpers shared by Astro pages (server) and Preact islands (browser). */
export const locales = ['en', 'es'] as const;
export type Locale = (typeof locales)[number];
export type Vars = Record<string, string | number>;
export type Translate = (text: string, vars?: Vars) => string;

/** Where the language switcher stores the explicit choice. */
export const LOCALE_KEY = 'lang';

export const localeFromPath = (pathname: string): Locale => (/^\/es(\/|$)/.test(pathname) ? 'es' : 'en');

/** Path without the locale prefix: `/es/dashboard` becomes `/dashboard`. */
export const stripLocale = (pathname: string): string => pathname.replace(/^\/es(?=\/|$)/, '') || '/';

/** Prefixes internal paths for the locale; external URLs and anchors stay as they are. */
export const localizePath = (path: string, locale: Locale): string => {
  if (!path.startsWith('/') || path.startsWith('//')) return path;
  const bare = stripLocale(path);
  if (locale === 'en') return bare;
  return bare === '/' ? '/es' : `/es${bare.startsWith('/') ? '' : '/'}${bare}`;
};

/** The English text is the key, so a missing entry falls back to readable English. */
export const createTranslate =
  (locale: Locale, dictionary: Record<string, string>): Translate =>
  (text, vars) => {
    const template = locale === 'es' ? (dictionary[text] ?? text) : text;
    return vars ? template.replace(/\{(\w+)\}/g, (match, name: string) => String(vars[name] ?? match)) : template;
  };
