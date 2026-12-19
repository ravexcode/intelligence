import { createTranslate, localeFromPath, localizePath } from './core';
import { appEs } from './es-app';
import { pagesEs } from './es-pages';

/** For `.astro` files: `const { t, l, locale } = useI18n(Astro.url);` */
export function useI18n(url: URL) {
  const locale = localeFromPath(url.pathname);
  return {
    locale,
    t: createTranslate(locale, { ...appEs, ...pagesEs }),
    l: (path: string) => localizePath(path, locale),
  };
}
