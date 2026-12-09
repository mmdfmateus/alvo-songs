import { describe, expect, it } from "vitest";
import { serverBaseUrl } from "./base-url";

describe("serverBaseUrl", () => {
  it("prefers APP_URL and strips trailing slash", () => {
    expect(
      serverBaseUrl({ APP_URL: "https://app.example.com/", AUTH_URL: "https://auth.example.com", VERCEL_URL: "v.example.com" }),
    ).toBe("https://app.example.com");
  });
  it("uses the origin of AUTH_URL", () => {
    expect(serverBaseUrl({ AUTH_URL: "https://auth.example.com/api/auth", VERCEL_URL: "v.example.com" })).toBe("https://auth.example.com");
    expect(serverBaseUrl({ AUTH_URL: "https://auth.example.com/" })).toBe("https://auth.example.com");
  });
  it("uses VERCEL_URL", () => {
    expect(serverBaseUrl({ VERCEL_URL: "v.example.com" })).toBe("https://v.example.com");
  });
  it("falls back to localhost with PORT", () => {
    expect(serverBaseUrl({ PORT: "4000" })).toBe("http://localhost:4000");
    expect(serverBaseUrl({})).toBe("http://localhost:3000");
  });
  it("ignores empty values", () => {
    expect(serverBaseUrl({ APP_URL: "", AUTH_URL: "", VERCEL_URL: "" })).toBe("http://localhost:3000");
  });
});
