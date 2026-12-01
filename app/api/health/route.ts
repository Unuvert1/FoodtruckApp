// Is the site up, and can it reach its database?
//
// Deliberately unauthenticated and deliberately uninformative: an uptime
// monitor needs a status code, and anyone else gets nothing they could use.
// No version, no environment, no error text -- a health check that leaks what
// broke is a reconnaissance endpoint.

import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = Date.now();
  try {
    // The cheapest query that proves a real round trip to Postgres. Counting
    // rows would pass just as well and cost more as the table grows.
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    console.error("[health] database unreachable", error);
    return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  return Response.json(
    { ok: true, databaseMs: Date.now() - startedAt },
    { headers: { "Cache-Control": "no-store" } }
  );
}
