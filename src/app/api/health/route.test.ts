import { describe, expect, it } from "vitest";
import { GET, dynamic } from "./route";

describe("GET /api/health", () => {
  it("returns 200 { status: ok }", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });
  it("is force-dynamic", () => {
    expect(dynamic).toBe("force-dynamic");
  });
});
