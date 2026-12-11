// Fail-fast env check run by entrypoint.sh. Reuses the app's policy.
import { requiresAuthSecrets, resolveAppEnv } from "./app-env.mjs";

const appEnv = process.env.APP_ENV;
if (appEnv && !["production", "preview", "development"].includes(appEnv)) {
  console.error(
    `ERROR: invalid APP_ENV "${appEnv}" (expected production|preview|development)`,
  );
  process.exit(1);
}

const required = ["DATABASE_URL", "DATABASE_URL_UNPOOLED"];
if (requiresAuthSecrets(process.env)) {
  required.push("AUTH_SECRET", "AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET");
}

const missing = required.filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.error(
    `ERROR: missing required environment variables (APP_ENV resolves to "${resolveAppEnv(process.env)}"): ${missing.join(", ")}`,
  );
  process.exit(1);
}
