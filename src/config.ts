/**
 * Public, per-environment configuration read from Vite variables.
 * Everything here is visible in the browser: never add a secret.
 */
export interface AppConfig {
  /**
   * Where the early-access form is sent, or null while registration is closed.
   * The site only talks to the Intelligence API, and that API has not defined
   * this route yet: it opens when both variables are set.
   */
  interestUrl: string | null;
  useMocks: boolean;
}

export function readConfig(env: ImportMetaEnv = import.meta.env): AppConfig {
  const apiUrl = env.VITE_API_URL?.trim().replace(/\/+$/, "");
  const path = env.VITE_INTEREST_PATH?.trim().replace(/^\/+/, "");
  return {
    interestUrl: apiUrl && path ? `${apiUrl}/${path}` : null,
    useMocks: env.VITE_USE_MOCKS === "true",
  };
}
