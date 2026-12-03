/** Copy of the coming-soon landing only: the rest of the app is Spanish. */
export type Lang = 'es' | 'en';
export type EmailError = 'required' | 'invalid';

const KEY = 'landing-lang';

const es = {
  title: 'Muy Pronto · Intelligence',
  headline: 'Muy Pronto',
  emailLabel: 'Tu correo',
  placeholder: 'nombre@ejemplo.com',
  submit: 'Unirme a la Lista',
  errors: {
    required: 'Escribe tu correo.',
    invalid: 'Escribe un correo válido, como nombre@ejemplo.com.',
  },
  notice: 'Las inscripciones aún no están abiertas. No hemos guardado tu correo.',
  language: 'Idioma',
  toLight: 'Cambiar a tema claro',
  toDark: 'Cambiar a tema oscuro',
};

export type Copy = typeof es;

export const COPY: Record<Lang, Copy> = {
  es,
  en: {
    title: 'Coming Soon · Intelligence',
    headline: 'Coming Soon',
    emailLabel: 'Your email',
    placeholder: 'name@example.com',
    submit: 'Join the Waitlist',
    errors: {
      required: 'Enter your email.',
      invalid: 'Enter a valid email, like name@example.com.',
    },
    notice: 'Sign-ups are not open yet. We have not saved your email.',
    language: 'Language',
    toLight: 'Switch to light theme',
    toDark: 'Switch to dark theme',
  },
};

/** The remembered choice, else the first browser preference we support, else English. */
export function detectLang(stored: string | null, preferred: readonly string[]): Lang {
  if (stored === 'es' || stored === 'en') return stored;
  const match = preferred.map((tag) => tag.slice(0, 2).toLowerCase()).find(isLang);
  return match ?? 'en';
}

function isLang(value: string): value is Lang {
  return value === 'es' || value === 'en';
}

export function readLang(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** A UI preference, not user data. */
export function storeLang(lang: Lang): void {
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // Storage blocked: the language still applies for this visit.
  }
}
