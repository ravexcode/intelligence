import { describe, expect, it } from "vitest";
import { readConfig } from "@/config";

const env = (vars: object) => readConfig(vars as ImportMetaEnv);

describe("readConfig", () => {
  it("keeps registration closed until both the API and its route are set", () => {
    expect(env({}).interestUrl).toBeNull();
    expect(env({ VITE_API_URL: "https://api.example.test" }).interestUrl).toBeNull();
    expect(env({ VITE_API_URL: " ", VITE_INTEREST_PATH: "v1/x" }).interestUrl).toBeNull();
  });

  it("joins the API URL and the route", () => {
    expect(env({ VITE_API_URL: "https://api.example.test/", VITE_INTEREST_PATH: "/v1/x" }).interestUrl).toBe(
      "https://api.example.test/v1/x",
    );
  });
});
