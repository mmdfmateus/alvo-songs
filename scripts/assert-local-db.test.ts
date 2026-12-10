import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  assertLocalDatabase,
  findNonLocalDatabaseUrls,
} from "./assert-local-db";

const local = "postgresql://u:secret@localhost:5432/db";
const local2 = "postgresql://u:secret@127.0.0.1:5433/db";
const remote = "postgresql://u:secret@ep-x.neon.tech/db";

describe("findNonLocalDatabaseUrls", () => {
  it("accepts localhost and 127.0.0.1 with ports", () => {
    expect(
      findNonLocalDatabaseUrls({
        DATABASE_URL: local,
        DATABASE_URL_UNPOOLED: local2,
      }),
    ).toEqual([]);
  });

  it("flags a remote pooled URL", () => {
    const problems = findNonLocalDatabaseUrls({
      DATABASE_URL: remote,
      DATABASE_URL_UNPOOLED: local,
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("DATABASE_URL");
    expect(problems[0]).toContain("ep-x.neon.tech");
  });

  it("flags a remote unpooled URL only", () => {
    const problems = findNonLocalDatabaseUrls({
      DATABASE_URL: local,
      DATABASE_URL_UNPOOLED: remote,
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("DATABASE_URL_UNPOOLED");
  });

  it("flags missing variables", () => {
    expect(findNonLocalDatabaseUrls({ DATABASE_URL: local })).toHaveLength(1);
    expect(findNonLocalDatabaseUrls({})).toHaveLength(2);
  });

  it("flags unparseable URLs without echoing them", () => {
    const problems = findNonLocalDatabaseUrls({
      DATABASE_URL: "not a url secret",
      DATABASE_URL_UNPOOLED: local,
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).not.toContain("secret");
  });

  it.each([
    "postgresql://u:secret@localhost.evil.com/db",
    "postgresql://u:secret@127.0.0.1.nip.io/db",
    "postgresql://u:secret@db.example.com/db",
  ])("flags lookalike host %s", (url) => {
    expect(
      findNonLocalDatabaseUrls({
        DATABASE_URL: url,
        DATABASE_URL_UNPOOLED: local,
      }),
    ).toHaveLength(1);
  });
});

describe("assertLocalDatabase", () => {
  it("does not throw for local URLs", () => {
    expect(() =>
      assertLocalDatabase({
        DATABASE_URL: local,
        DATABASE_URL_UNPOOLED: local,
      }),
    ).not.toThrow();
  });

  it("throws without leaking the password", () => {
    let message = "";
    try {
      assertLocalDatabase({
        DATABASE_URL: remote,
        DATABASE_URL_UNPOOLED: remote,
      });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain("ep-x.neon.tech");
    expect(message).not.toContain("secret");
  });
});

describe("CLI", () => {
  const script = path.resolve(import.meta.dirname, "assert-local-db.ts");
  const tsx = path.resolve(import.meta.dirname, "../node_modules/.bin/tsx");
  const run = (env: Record<string, string>) =>
    spawnSync(tsx, [script], {
      cwd: mkdtempSync(path.join(tmpdir(), "assert-local-db-")),
      env: { PATH: process.env.PATH ?? "", ...env } as unknown as NodeJS.ProcessEnv,
      encoding: "utf8",
    });

  it("exits 1 for a remote DATABASE_URL and hides the password", () => {
    const result = run({
      DATABASE_URL: remote,
      DATABASE_URL_UNPOOLED: remote,
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Refusing to run");
    expect(result.stderr).not.toContain("secret");
  });

  it("exits 0 for local URLs", () => {
    const result = run({
      DATABASE_URL: local,
      DATABASE_URL_UNPOOLED: local2,
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Local DB check OK");
  });
});
