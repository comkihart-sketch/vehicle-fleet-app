import { NextResponse } from "next/server";
import { getDb, nowThaiDateTime } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import type { Trip, TripCheckpoint, LocationLog } from "@/lib/types";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const driverIdParam = searchParams.get("driverId");
  const vehicleIdParam = searchParams.get("vehicleId");
  const includeDetails = searchParams.get("details") === "1";

  const filterDriverId =
    user.role === "DRIVER"
      ? user.id
      : driverIdParam
      ? Number(driverIdParam)
      : null;
  const filterStatus = status && status !== "ALL" ? status : null;
  const filterVehicleId = vehicleIdParam ? Number(vehicleIdParam) : null;

  const sql = await getDb();

  const trips = (await sql`
    SELECT t.*,
           v.plate_number, v.brand_model, v.current_odometer AS vehicle_odometer,
           v.last_lat AS vehicle_lat, v.last_lng AS vehicle_lng, v.last_updated_at AS vehicle_last_updated,
           u.name AS driver_name, u.phone AS driver_phone, u.avatar_color AS driver_avatar_color
    FROM trips t
    JOIN vehicles v ON t.vehicle_id = v.id
    JOIN users u ON t.driver_id = u.id
    WHERE (${filterDriverId}::int IS NULL OR t.driver_id = ${filterDriverId})
      AND (${filterStatus}::text IS NULL OR t.status = ${filterStatus})
      AND (${filterVehicleId}::int IS NULL OR t.vehicle_id = ${filterVehicleId})
    ORDER BY
      CASE t.status
        WHEN 'DEPARTED' THEN 1
        WHEN 'ARRIVED' THEN 2
        WHEN 'PLANNED' THEN 3
        WHEN 'COMPLETED' THEN 4
        ELSE 5
      END,
      t.scheduled_at DESC
  `) as unknown as Trip[];

  if (includeDetails && trips.length > 0) {
    const tripIds = trips.map((t) => t.id);
    const [allCps, allLogs] = await Promise.all([
      sql`SELECT * FROM trip_checkpoints WHERE trip_id = ANY(${tripIds}) ORDER BY id ASC`,
      sql`SELECT * FROM location_logs WHERE trip_id = ANY(${tripIds}) ORDER BY id ASC`,
    ]);

    const cpByTrip = new Map<number, TripCheckpoint[]>();
    for (const cp of allCps as unknown as TripCheckpoint[]) {
      const list = cpByTrip.get(cp.trip_id) || [];
      list.push(cp);
      cpByTrip.set(cp.trip_id, list);
    }

    const logByTrip = new Map<number, LocationLog[]>();
    for (const log of allLogs as unknown as LocationLog[]) {
      const list = logByTrip.get(log.trip_id) || [];
      list.push(log);
      logByTrip.set(log.trip_id, list);
    }

    for (const trip of trips) {
      trip.checkpoints = cpByTrip.get(trip.id) || [];
      trip.location_logs = logByTrip.get(trip.id) || [];
    }
  }

  return NextResponse.json({ trips });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "เฉพาะหัวหน้าแผนกเท่านั้นที่สร้างแผนเดินรถได้" },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const {
      vehicle_id,
      driver_id,
      title,
      destination_name,
      destination_lat,
      destination_lng,
      requester_name,
      scheduled_at,
      notes,
    } = body;

    if (!vehicle_id || !driver_id || !title || !destination_name || !scheduled_at) {
      return NextResponse.json(
        { error: "กรุณากรอกข้อมูลแผนการเดินรถให้ครบถ้วน" },
        { status: 400 }
      );
    }

    const sql = await getDb();
    const now = nowThaiDateTime();
    const destLat =
      destination_lat !== undefined && destination_lat !== ""
        ? Number(destination_lat)
        : null;
    const destLng =
      destination_lng !== undefined && destination_lng !== ""
        ? Number(destination_lng)
        : null;

    const inserted = await sql`
      INSERT INTO trips (
        vehicle_id, driver_id, created_by, title, destination_name,
        destination_lat, destination_lng, requester_name, scheduled_at,
        status, notes, created_at, updated_at
      )
      VALUES (
        ${Number(vehicle_id)},
        ${Number(driver_id)},
        ${user.id},
        ${String(title).trim()},
        ${String(destination_name).trim()},
        ${destLat},
        ${destLng},
        ${requester_name ? String(requester_name).trim() : ""},
        ${String(scheduled_at).replace("T", " ")},
        'PLANNED',
        ${notes ? String(notes).trim() : null},
        ${now},
        ${now}
      )
      RETURNING id
    `;

    const tripId = inserted[0].id;
    const rows = await sql`
      SELECT t.*,
             v.plate_number, v.brand_model, v.current_odometer AS vehicle_odometer,
             u.name AS driver_name, u.phone AS driver_phone, u.avatar_color AS driver_avatar_color
      FROM trips t
      JOIN vehicles v ON t.vehicle_id = v.id
      JOIN users u ON t.driver_id = u.id
      WHERE t.id = ${tripId}
      LIMIT 1
    `;

    return NextResponse.json({ trip: rows[0] }, { status: 201 });
  } catch (err) {
    console.error("Create trip error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถสร้างแผนเดินรถได้" },
      { status: 500 }
    );
  }
}
