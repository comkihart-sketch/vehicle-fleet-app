import { NextResponse } from "next/server";
import { getDb, nowThaiDateTime } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import type { Trip, TripCheckpoint, LocationLog } from "@/lib/types";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }

  const { id } = await context.params;
  const tripId = Number(id);
  const sql = await getDb();

  const rows = await sql`
    SELECT t.*,
           v.plate_number, v.brand_model, v.current_odometer AS vehicle_odometer,
           v.last_lat AS vehicle_lat, v.last_lng AS vehicle_lng, v.last_updated_at AS vehicle_last_updated,
           u.name AS driver_name, u.phone AS driver_phone, u.avatar_color AS driver_avatar_color
    FROM trips t
    JOIN vehicles v ON t.vehicle_id = v.id
    JOIN users u ON t.driver_id = u.id
    WHERE t.id = ${tripId}
    LIMIT 1
  `;

  const trip = rows[0] as Trip | undefined;
  if (!trip) {
    return NextResponse.json({ error: "ไม่พบข้อมูลงานเดินรถ" }, { status: 404 });
  }

  if (user.role === "DRIVER" && trip.driver_id !== user.id) {
    return NextResponse.json({ error: "ไม่มีสิทธิ์เข้าถึงงานนี้" }, { status: 403 });
  }

  const [checkpoints, locationLogs] = await Promise.all([
    sql`SELECT * FROM trip_checkpoints WHERE trip_id = ${tripId} ORDER BY id ASC`,
    sql`SELECT * FROM location_logs WHERE trip_id = ${tripId} ORDER BY id ASC`,
  ]);

  trip.checkpoints = checkpoints as unknown as TripCheckpoint[];
  trip.location_logs = locationLogs as unknown as LocationLog[];

  return NextResponse.json({ trip });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "ไม่มีสิทธิ์ดำเนินการ" }, { status: 403 });
  }

  const { id } = await context.params;
  const tripId = Number(id);
  const body = await request.json();
  const sql = await getDb();

  const rows = await sql`SELECT * FROM trips WHERE id = ${tripId} LIMIT 1`;
  const existing = rows[0] as Trip | undefined;
  if (!existing) {
    return NextResponse.json({ error: "ไม่พบงานเดินรถ" }, { status: 404 });
  }

  if (body.status === "CANCELLED") {
    const now = nowThaiDateTime();
    await sql`UPDATE trips SET status = 'CANCELLED', updated_at = ${now} WHERE id = ${tripId}`;
    if (existing.status === "DEPARTED" || existing.status === "ARRIVED") {
      await sql`UPDATE vehicles SET status = 'AVAILABLE' WHERE id = ${existing.vehicle_id}`;
    }
  }

  const updatedRows = await sql`SELECT * FROM trips WHERE id = ${tripId} LIMIT 1`;
  return NextResponse.json({ trip: updatedRows[0] });
}
