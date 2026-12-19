import { createTranslate, localizePath, type Locale } from './core';
import { appEs } from './es-app';

/** For islands: the page passes `lang`, so server and browser render the same text. */
export function appI18n(lang: Locale) {
  return {
    lang,
    t: createTranslate(lang, appEs),
    l: (path: string) => localizePath(path, lang),
  };
}

export type AppI18n = ReturnType<typeof appI18n>;
export interface LangProps {
  lang: Locale;
}
