/**
 * Server-side base URL: APP_URL, then the origin of AUTH_URL (which may be
 * `https://host/api/auth`), then https://VERCEL_URL, then localhost.
 */
export function serverBaseUrl(
  processEnv: Record<string, string | undefined>,
): string {
  const { APP_URL, AUTH_URL, VERCEL_URL, PORT } = processEnv;
  if (APP_URL) return APP_URL.replace(/\/+$/, "");
  if (AUTH_URL) return new URL(AUTH_URL).origin;
  if (VERCEL_URL) return `https://${VERCEL_URL}`;
  return `http://localhost:${PORT ?? 3000}`;
}
