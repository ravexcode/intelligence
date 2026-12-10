/**
 * Public, per-environment configuration read from Vite variables.
 * Everything here is visible in the browser: never add a secret.
 */
export type AppEnv = "local" | "staging" | "production";

export interface AppConfig {
  apiUrl: string;
  apiVersion: string;
  apiBase: string;
  env: AppEnv;
  errorReportUrl: string | null;
  useMocks: boolean;
}

export class ConfigError extends Error {
  constructor(readonly variable: string) {
    super(`Missing required public variable ${variable}. Copy .env.example to .env and set it.`);
    this.name = "ConfigError";
  }
}

function parseEnv(value: string | undefined): AppEnv {
  return value === "staging" || value === "production" ? value : "local";
}

export function readConfig(env: ImportMetaEnv = import.meta.env): AppConfig {
  const apiUrl = env.VITE_API_URL?.trim();
  if (!apiUrl) throw new ConfigError("VITE_API_URL");
  const apiVersion = env.VITE_API_VERSION?.trim() || "v1";
  return {
    apiUrl: apiUrl.replace(/\/+$/, ""),
    apiVersion,
    apiBase: `${apiUrl.replace(/\/+$/, "")}/${apiVersion}`,
    env: parseEnv(env.VITE_APP_ENV),
    errorReportUrl: env.VITE_ERROR_REPORT_URL?.trim() || null,
    useMocks: env.VITE_USE_MOCKS === "true",
  };
}
