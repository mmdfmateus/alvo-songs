import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);
const VARIABLES = ["DATABASE_URL", "DATABASE_URL_UNPOOLED"] as const;

/** Returns one problem description per variable that is not a local URL. Never includes credentials. */
export function findNonLocalDatabaseUrls(
  env: Record<string, string | undefined>,
): string[] {
  const problems: string[] = [];
  for (const name of VARIABLES) {
    const value = env[name];
    if (!value) {
      problems.push(`${name} is missing`);
      continue;
    }
    let hostname: string;
    try {
      hostname = new URL(value).hostname;
    } catch {
      problems.push(`${name} is not a valid URL`);
      continue;
    }
    if (!LOCAL_HOSTS.has(hostname)) {
      problems.push(
        `${name} points at ${hostname || "(no host)"}, not localhost/127.0.0.1`,
      );
    }
  }
  return problems;
}

export function assertLocalDatabase(
  env: Record<string, string | undefined>,
): void {
  const problems = findNonLocalDatabaseUrls(env);
  if (problems.length > 0) {
    throw new Error(`Refusing to run: ${problems.join("; ")}`);
  }
}

function main() {
  if (existsSync(".env")) process.loadEnvFile(".env");
  try {
    assertLocalDatabase(process.env);
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }
  const url = new URL(process.env.DATABASE_URL as string);
  console.log(`Local DB check OK: ${url.hostname}:${url.port || "5432"}`);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
