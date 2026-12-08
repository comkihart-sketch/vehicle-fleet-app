import { NextResponse } from "next/server";
import { getDb, nowThaiDateTime } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { OFFICE_HQ, type CheckpointType, type Trip } from "@/lib/types";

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

  const tripRows = await sql`SELECT * FROM trips WHERE id = ${tripId} LIMIT 1`;
  const trip = tripRows[0] as Trip | undefined;

  if (!trip) {
    return NextResponse.json({ error: "ไม่พบงานเดินรถ" }, { status: 404 });
  }

  if (user.role === "DRIVER" && trip.driver_id !== user.id) {
    return NextResponse.json(
      { error: "ไม่มีสิทธิ์บันทึกงานของผู้อื่น" },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const { checkpoint_type, odometer_reading, photo_data, lat, lng, note } =
      body as {
        checkpoint_type: CheckpointType;
        odometer_reading: number;
        photo_data?: string | null;
        lat?: number | null;
        lng?: number | null;
        note?: string | null;
      };

    const odo = Number(odometer_reading);
    if (!Number.isFinite(odo) || odo <= 0) {
      return NextResponse.json(
        { error: "กรุณากรอกเลขไมล์ให้ถูกต้อง (ต้องมากกว่า 0)" },
        { status: 400 }
      );
    }

    const now = nowThaiDateTime();

    if (checkpoint_type === "DEPART") {
      if (trip.status !== "PLANNED") {
        return NextResponse.json(
          { error: "งานนี้ได้บันทึกออกเดินทางไปแล้ว" },
          { status: 400 }
        );
      }

      const ptLat = lat ?? OFFICE_HQ.lat;
      const ptLng = lng ?? OFFICE_HQ.lng;

      await sql`
        INSERT INTO trip_checkpoints (trip_id, checkpoint_type, odometer_reading, photo_data, lat, lng, note, recorded_at)
        VALUES (${tripId}, 'DEPART', ${odo}, ${photo_data || null}, ${ptLat}, ${ptLng}, ${note || null}, ${now})
      `;
      await sql`
        UPDATE trips SET status = 'DEPARTED', start_odometer = ${odo}, updated_at = ${now} WHERE id = ${tripId}
      `;
      await sql`
        UPDATE vehicles SET status = 'IN_USE', current_odometer = ${odo}, last_lat = ${ptLat}, last_lng = ${ptLng}, last_updated_at = ${now} WHERE id = ${trip.vehicle_id}
      `;
      await sql`
        INSERT INTO location_logs (trip_id, vehicle_id, driver_id, lat, lng, speed, recorded_at)
        VALUES (${tripId}, ${trip.vehicle_id}, ${trip.driver_id}, ${ptLat}, ${ptLng}, 0, ${now})
      `;
    } else if (checkpoint_type === "ARRIVE") {
      if (trip.status !== "DEPARTED") {
        return NextResponse.json(
          { error: "ต้องบันทึกก่อนออกเดินทางก่อนจึงจะบันทึกถึงที่หมายได้" },
          { status: 400 }
        );
      }
      if (trip.start_odometer !== null && odo < trip.start_odometer) {
        return NextResponse.json(
          {
            error: `เลขไมล์เมื่อถึงที่หมาย (${odo.toLocaleString()}) ต้องไม่น้อยกว่าเลขไมล์ก่อนออกเดินทาง (${trip.start_odometer.toLocaleString()})`,
          },
          { status: 400 }
        );
      }

      const ptLat = lat ?? trip.destination_lat ?? OFFICE_HQ.lat;
      const ptLng = lng ?? trip.destination_lng ?? OFFICE_HQ.lng;

      await sql`
        INSERT INTO trip_checkpoints (trip_id, checkpoint_type, odometer_reading, photo_data, lat, lng, note, recorded_at)
        VALUES (${tripId}, 'ARRIVE', ${odo}, ${photo_data || null}, ${ptLat}, ${ptLng}, ${note || null}, ${now})
      `;
      await sql`
        UPDATE trips SET status = 'ARRIVED', arrive_odometer = ${odo}, updated_at = ${now} WHERE id = ${tripId}
      `;
      await sql`
        UPDATE vehicles SET current_odometer = ${odo}, last_lat = ${ptLat}, last_lng = ${ptLng}, last_updated_at = ${now} WHERE id = ${trip.vehicle_id}
      `;
      await sql`
        INSERT INTO location_logs (trip_id, vehicle_id, driver_id, lat, lng, speed, recorded_at)
        VALUES (${tripId}, ${trip.vehicle_id}, ${trip.driver_id}, ${ptLat}, ${ptLng}, 0, ${now})
      `;
    } else if (checkpoint_type === "RETURN") {
      if (trip.status !== "ARRIVED") {
        return NextResponse.json(
          { error: "ต้องบันทึกถึงที่หมายก่อนจึงจะบันทึกกลับถึงที่ทำงานได้" },
          { status: 400 }
        );
      }
      const minOdo = trip.arrive_odometer ?? trip.start_odometer ?? 0;
      if (odo < minOdo) {
        return NextResponse.json(
          {
            error: `เลขไมล์กลับถึงที่ทำงาน (${odo.toLocaleString()}) ต้องไม่น้อยกว่าเลขไมล์เมื่อถึงที่หมาย (${minOdo.toLocaleString()})`,
          },
          { status: 400 }
        );
      }

      const ptLat = lat ?? OFFICE_HQ.lat;
      const ptLng = lng ?? OFFICE_HQ.lng;
      const totalDist =
        trip.start_odometer !== null ? Math.max(0, odo - trip.start_odometer) : 0;

      await sql`
        INSERT INTO trip_checkpoints (trip_id, checkpoint_type, odometer_reading, photo_data, lat, lng, note, recorded_at)
        VALUES (${tripId}, 'RETURN', ${odo}, ${photo_data || null}, ${ptLat}, ${ptLng}, ${note || null}, ${now})
      `;
      await sql`
        UPDATE trips SET status = 'COMPLETED', return_odometer = ${odo}, total_distance = ${totalDist}, location_requested_at = NULL, updated_at = ${now} WHERE id = ${tripId}
      `;
      await sql`
        UPDATE vehicles SET status = 'AVAILABLE', current_odometer = ${odo}, last_lat = ${ptLat}, last_lng = ${ptLng}, last_updated_at = ${now} WHERE id = ${trip.vehicle_id}
      `;
      await sql`
        INSERT INTO location_logs (trip_id, vehicle_id, driver_id, lat, lng, speed, recorded_at)
        VALUES (${tripId}, ${trip.vehicle_id}, ${trip.driver_id}, ${ptLat}, ${ptLng}, 0, ${now})
      `;
    } else {
      return NextResponse.json(
        { error: "ประเภทจุดเช็คอินไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const [updatedRows, checkpoints] = await Promise.all([
      sql`
        SELECT t.*,
               v.plate_number, v.brand_model, v.current_odometer AS vehicle_odometer,
               u.name AS driver_name, u.phone AS driver_phone, u.avatar_color AS driver_avatar_color
        FROM trips t
        JOIN vehicles v ON t.vehicle_id = v.id
        JOIN users u ON t.driver_id = u.id
        WHERE t.id = ${tripId}
        LIMIT 1
      `,
      sql`SELECT * FROM trip_checkpoints WHERE trip_id = ${tripId} ORDER BY id ASC`,
    ]);

    return NextResponse.json({
      trip: { ...(updatedRows[0] as object), checkpoints },
    });
  } catch (err) {
    console.error("Checkpoint error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกเลขไมล์ได้" },
      { status: 500 }
    );
  }
}
