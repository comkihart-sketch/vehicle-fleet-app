import { NextResponse } from "next/server";
import { getDb, nowThaiDateTime } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  const sql = await getDb();
  const users = await sql`
    SELECT id, username, name, phone, role, avatar_color, is_active, created_at
    FROM users
    ORDER BY role ASC, id ASC
  `;
  return NextResponse.json({ users });
}

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ error: "ไม่มีสิทธิ์ดำเนินการ" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { username, password, name, phone, role, avatar_color } = body;
    if (!username || !name) {
      return NextResponse.json(
        { error: "กรุณากรอกชื่อ-นามสกุล และ Username ให้ครบถ้วน" },
        { status: 400 }
      );
    }

    const sql = await getDb();
    const now = nowThaiDateTime();
    const rows = await sql`
      INSERT INTO users (username, password, name, phone, role, avatar_color, created_at)
      VALUES (
        ${String(username).trim().toLowerCase()},
        ${password ? String(password) : ""},
        ${String(name).trim()},
        ${phone || ""},
        ${role === "ADMIN" ? "ADMIN" : "DRIVER"},
        ${avatar_color || "#0284c7"},
        ${now}
      )
      RETURNING id, username, name, phone, role, avatar_color, is_active, created_at
    `;

    return NextResponse.json({ user: rows[0] }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("unique") || msg.includes("duplicate")) {
      return NextResponse.json(
        { error: "ชื่อผู้ใช้นี้มีอยู่แล้ว" },
        { status: 409 }
      );
    }
    console.error("Create user error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถเพิ่มผู้ใช้งานได้" },
      { status: 500 }
    );
  }
}
