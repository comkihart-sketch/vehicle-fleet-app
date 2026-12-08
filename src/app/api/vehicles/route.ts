import { NextResponse } from "next/server";
import { getDb, nowThaiDateTime } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { OFFICE_HQ } from "@/lib/types";

export async function GET() {
  const sql = await getDb();
  const vehicles = await sql`SELECT * FROM vehicles ORDER BY id ASC`;
  return NextResponse.json({ vehicles });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "ไม่มีสิทธิ์ดำเนินการ" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const {
      plate_number,
      brand_model,
      fuel_type,
      current_odometer,
      oil_change_interval,
      last_oil_change_odometer,
      tax_expiry,
      insurance_expiry,
    } = body;

    if (!plate_number || !brand_model) {
      return NextResponse.json(
        { error: "กรุณากรอกทะเบียนรถและยี่ห้อ/รุ่น" },
        { status: 400 }
      );
    }

    const odo = Number(current_odometer) || 0;
    const oilInterval = Number(oil_change_interval) || 10000;
    const lastOilOdo =
      last_oil_change_odometer !== undefined && last_oil_change_odometer !== ""
        ? Number(last_oil_change_odometer)
        : odo;
    const now = nowThaiDateTime();

    const sql = await getDb();
    const rows = await sql`
      INSERT INTO vehicles (
        plate_number, brand_model, fuel_type, current_odometer,
        oil_change_interval, last_oil_change_odometer,
        status, tax_expiry, insurance_expiry,
        last_lat, last_lng, last_updated_at
      ) VALUES (
        ${String(plate_number).trim()},
        ${String(brand_model).trim()},
        ${fuel_type || "ดีเซล"},
        ${odo},
        ${oilInterval},
        ${lastOilOdo},
        'AVAILABLE',
        ${tax_expiry || "2027-12-31"},
        ${insurance_expiry || "2027-12-31"},
        ${OFFICE_HQ.lat},
        ${OFFICE_HQ.lng},
        ${now}
      )
      RETURNING *
    `;

    return NextResponse.json({ vehicle: rows[0] }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("unique") || msg.includes("duplicate")) {
      return NextResponse.json(
        { error: "ทะเบียนรถนี้มีอยู่ในระบบแล้ว" },
        { status: 409 }
      );
    }
    console.error("Create vehicle error:", err);
    return NextResponse.json({ error: "ไม่สามารถเพิ่มรถได้" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "ไม่มีสิทธิ์ดำเนินการ" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const {
      id,
      status,
      current_odometer,
      oil_change_interval,
      last_oil_change_odometer,
      tax_expiry,
      insurance_expiry,
    } = body;

    if (!id) {
      return NextResponse.json({ error: "ไม่พบรหัสรถ" }, { status: 400 });
    }

    const vehicleId = Number(id);
    const sql = await getDb();

    if (status) {
      await sql`UPDATE vehicles SET status = ${status} WHERE id = ${vehicleId}`;
    }
    if (current_odometer !== undefined && current_odometer !== "") {
      await sql`UPDATE vehicles SET current_odometer = ${Number(current_odometer)} WHERE id = ${vehicleId}`;
    }
    if (oil_change_interval !== undefined && oil_change_interval !== "") {
      await sql`UPDATE vehicles SET oil_change_interval = ${Number(oil_change_interval)} WHERE id = ${vehicleId}`;
    }
    if (
      last_oil_change_odometer !== undefined &&
      last_oil_change_odometer !== ""
    ) {
      await sql`UPDATE vehicles SET last_oil_change_odometer = ${Number(last_oil_change_odometer)} WHERE id = ${vehicleId}`;
    }
    if (tax_expiry) {
      await sql`UPDATE vehicles SET tax_expiry = ${tax_expiry} WHERE id = ${vehicleId}`;
    }
    if (insurance_expiry) {
      await sql`UPDATE vehicles SET insurance_expiry = ${insurance_expiry} WHERE id = ${vehicleId}`;
    }

    const rows = await sql`SELECT * FROM vehicles WHERE id = ${vehicleId} LIMIT 1`;
    return NextResponse.json({ vehicle: rows[0] });
  } catch (err) {
    console.error("Update vehicle error:", err);
    return NextResponse.json(
      { error: "อัปเดตข้อมูลรถไม่สำเร็จ" },
      { status: 500 }
    );
  }
}
