import { describe, expect, it } from "vitest";
import { requiresAuthSecrets, resolveAppEnv } from "./app-env.js";

describe("resolveAppEnv", () => {
  it("defaults to development", () => {
    expect(resolveAppEnv({})).toBe("development");
  });
  it("falls back to VERCEL_ENV", () => {
    expect(resolveAppEnv({ VERCEL_ENV: "production" })).toBe("production");
    expect(resolveAppEnv({ VERCEL_ENV: "preview" })).toBe("preview");
    expect(resolveAppEnv({ VERCEL_ENV: "development" })).toBe("development");
    expect(resolveAppEnv({ VERCEL_ENV: "weird" })).toBe("development");
  });
  it("APP_ENV wins over VERCEL_ENV", () => {
    expect(resolveAppEnv({ APP_ENV: "preview", VERCEL_ENV: "production" })).toBe("preview");
    expect(resolveAppEnv({ APP_ENV: "production", VERCEL_ENV: "preview" })).toBe("production");
  });
  it("unknown APP_ENV falls through to VERCEL_ENV (zod rejects it separately)", () => {
    expect(resolveAppEnv({ APP_ENV: "staging", VERCEL_ENV: "production" })).toBe("production");
    expect(resolveAppEnv({ APP_ENV: "staging" })).toBe("development");
  });
  it("empty APP_ENV is ignored", () => {
    expect(resolveAppEnv({ APP_ENV: "", VERCEL_ENV: "preview" })).toBe("preview");
  });
});

describe("requiresAuthSecrets", () => {
  it("is true only for production", () => {
    expect(requiresAuthSecrets({ APP_ENV: "production" })).toBe(true);
    expect(requiresAuthSecrets({ VERCEL_ENV: "production" })).toBe(true);
    expect(requiresAuthSecrets({ APP_ENV: "preview" })).toBe(false);
    expect(requiresAuthSecrets({ VERCEL_ENV: "preview" })).toBe(false);
    expect(requiresAuthSecrets({ NODE_ENV: "production" })).toBe(false);
    expect(requiresAuthSecrets({})).toBe(false);
  });
});
