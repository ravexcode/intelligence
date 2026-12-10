import { describe, expect, it } from "vitest";
import { ConfigError, readConfig } from "@/config";

describe("readConfig", () => {
  it("fails naming the variable when the API URL is missing", () => {
    expect(() => readConfig({} as ImportMetaEnv)).toThrow(ConfigError);
    expect(() => readConfig({} as ImportMetaEnv)).toThrow(/VITE_API_URL/);
  });

  it("builds the versioned API base", () => {
    const c = readConfig({ VITE_API_URL: "http://localhost:3000/", VITE_API_VERSION: "v1" } as ImportMetaEnv);
    expect(c.apiBase).toBe("http://localhost:3000/v1");
    expect(c.env).toBe("local");
  });
});
