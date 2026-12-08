import { NextResponse } from "next/server";
import { getDb, nowThaiDateTime } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import type { Trip } from "@/lib/types";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "เฉพาะหัวหน้าแผนกเท่านั้นที่เรียกดูตำแหน่งได้" },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const tripId = Number(id);
  const sql = await getDb();

  const rows = await sql`SELECT * FROM trips WHERE id = ${tripId} LIMIT 1`;
  const trip = rows[0] as Trip | undefined;

  if (!trip) {
    return NextResponse.json({ error: "ไม่พบงานเดินรถ" }, { status: 404 });
  }

  if (trip.status !== "DEPARTED" && trip.status !== "ARRIVED") {
    return NextResponse.json(
      { error: "เรียกดูตำแหน่งได้เฉพาะรถที่กำลังปฏิบัติงานอยู่เท่านั้น" },
      { status: 400 }
    );
  }

  const now = nowThaiDateTime();
  await sql`UPDATE trips SET location_requested_at = ${now} WHERE id = ${tripId}`;

  return NextResponse.json({ ok: true, requested_at: now });
}
