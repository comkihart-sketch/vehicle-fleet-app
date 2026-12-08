import { NextResponse } from "next/server";
import { getDb, todayThaiDate } from "@/lib/db";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const dateParam = searchParams.get("date"); // YYYY-MM-DD or "ALL"

  const todayStr = todayThaiDate();
  const targetDate = dateParam || todayStr;

  const sql = await getDb();

  const vehicles = await sql`
    SELECT id, plate_number, brand_model, fuel_type, status, last_updated_at
    FROM vehicles
    ORDER BY id ASC
  `;

  const trips =
    targetDate === "ALL"
      ? await sql`
          SELECT t.id, t.vehicle_id, t.title, t.destination_name, t.requester_name,
                 t.scheduled_at, t.status, t.total_distance, t.notes,
                 v.plate_number, v.brand_model,
                 u.name AS driver_name, u.avatar_color AS driver_avatar_color
          FROM trips t
          JOIN vehicles v ON t.vehicle_id = v.id
          JOIN users u ON t.driver_id = u.id
          WHERE t.status != 'CANCELLED'
          ORDER BY t.scheduled_at ASC
        `
      : await sql`
          SELECT t.id, t.vehicle_id, t.title, t.destination_name, t.requester_name,
                 t.scheduled_at, t.status, t.total_distance, t.notes,
                 v.plate_number, v.brand_model,
                 u.name AS driver_name, u.avatar_color AS driver_avatar_color
          FROM trips t
          JOIN vehicles v ON t.vehicle_id = v.id
          JOIN users u ON t.driver_id = u.id
          WHERE t.status != 'CANCELLED'
            AND LEFT(t.scheduled_at, 10) = ${targetDate}
          ORDER BY t.scheduled_at ASC
        `;

  return NextResponse.json({
    date: targetDate,
    today: todayStr,
    vehicles,
    trips,
  });
}
