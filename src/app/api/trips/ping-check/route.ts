import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ pendingTripId: null }, { status: 401 });
  }

  const sql = await getDb();
  const rows = await sql`
    SELECT id, location_requested_at
    FROM trips
    WHERE driver_id = ${user.id}
      AND status IN ('DEPARTED', 'ARRIVED')
      AND location_requested_at IS NOT NULL
    ORDER BY id ASC
    LIMIT 1
  `;

  const row = rows[0] as
    | { id: number; location_requested_at: string }
    | undefined;

  return NextResponse.json({
    pendingTripId: row?.id ?? null,
    requestedAt: row?.location_requested_at ?? null,
  });
}
