import { NextResponse } from "next/server";
import { getDb, nowThaiDateTime } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import type { Trip } from "@/lib/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }

  const { id } = await context.params;
  const tripId = Number(id);
  const sql = await getDb();

  const rows = await sql`SELECT * FROM trips WHERE id = ${tripId} LIMIT 1`;
  const trip = rows[0] as Trip | undefined;

  if (!trip) {
    return NextResponse.json({ error: "ไม่พบงานเดินรถ" }, { status: 404 });
  }

  if (user.role === "DRIVER" && trip.driver_id !== user.id) {
    return NextResponse.json(
      { error: "ไม่มีสิทธิ์ส่งพิกัดของงานผู้อื่น" },
      { status: 403 }
    );
  }

  if (trip.status !== "DEPARTED" && trip.status !== "ARRIVED") {
    return NextResponse.json(
      { error: "ส่งพิกัดได้เฉพาะงานที่กำลังเดินทางอยู่เท่านั้น" },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();
    const { lat, lng, speed } = body as {
      lat: number;
      lng: number;
      speed?: number;
    };

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return NextResponse.json({ error: "พิกัด GPS ไม่ถูกต้อง" }, { status: 400 });
    }

    const now = nowThaiDateTime();
    await sql`
      INSERT INTO location_logs (trip_id, vehicle_id, driver_id, lat, lng, speed, recorded_at)
      VALUES (${tripId}, ${trip.vehicle_id}, ${trip.driver_id}, ${lat}, ${lng}, ${speed ?? 0}, ${now})
    `;
    await sql`
      UPDATE vehicles SET last_lat = ${lat}, last_lng = ${lng}, last_updated_at = ${now} WHERE id = ${trip.vehicle_id}
    `;
    await sql`
      UPDATE trips SET location_requested_at = NULL, updated_at = ${now} WHERE id = ${tripId}
    `;

    return NextResponse.json({ ok: true, recorded_at: now });
  } catch (err) {
    console.error("Location log error:", err);
    return NextResponse.json(
      { error: "บันทึกพิกัดไม่สำเร็จ" },
      { status: 500 }
    );
  }
}
