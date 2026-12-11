// Liveness probe: must not touch the db or env validation.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ status: "ok" });
}
