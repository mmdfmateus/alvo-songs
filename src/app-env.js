/**
 * Platform-neutral deploy-environment resolution. Plain ESM JS because it is
 * imported by next.config.js / src/env.js.
 */

/** @typedef {"production" | "preview" | "development"} AppEnv */

const APP_ENVS = ["production", "preview", "development"];

/**
 * Resolve the deploy environment (not NODE_ENV: `next build` always sets that
 * to production).
 *
 * Order: explicit APP_ENV, then VERCEL_ENV (production -> production,
 * preview -> preview, anything else -> development), then "development".
 * An unknown APP_ENV falls through to the next step here; the zod schema in
 * src/env.js rejects it separately.
 *
 * @param {Record<string, string | undefined>} processEnv
 * @returns {AppEnv}
 */
export function resolveAppEnv(processEnv) {
  const explicit = processEnv.APP_ENV;
  if (explicit && APP_ENVS.includes(explicit)) return /** @type {AppEnv} */ (explicit);
  const vercel = processEnv.VERCEL_ENV;
  if (vercel === "production") return "production";
  if (vercel === "preview") return "preview";
  return "development";
}

/**
 * Auth.js secrets are required only on the production deploy.
 * @param {Record<string, string | undefined>} processEnv
 * @returns {boolean}
 */
export function requiresAuthSecrets(processEnv) {
  return resolveAppEnv(processEnv) === "production";
}
