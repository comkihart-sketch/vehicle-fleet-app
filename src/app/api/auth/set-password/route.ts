import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionCookieName } from "@/lib/auth";
import type { User } from "@/lib/types";

interface DbUserRow extends User {
  password: string;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { username, newPassword, confirmPassword } = body as {
      username?: string;
      newPassword?: string;
      confirmPassword?: string;
    };

    if (!username || !newPassword || !confirmPassword) {
      return NextResponse.json(
        { error: "กรุณากรอกรหัสผ่านใหม่และยืนยันรหัสผ่านให้ครบถ้วน" },
        { status: 400 }
      );
    }

    if (newPassword.length < 4) {
      return NextResponse.json(
        { error: "รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร" },
        { status: 400 }
      );
    }

    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { error: "รหัสผ่านทั้งสองช่องไม่ตรงกัน" },
        { status: 400 }
      );
    }

    const sql = await getDb();
    const rows = await sql`
      SELECT id, username, password, name, phone, role, avatar_color, is_active, created_at
      FROM users
      WHERE username = ${username.trim().toLowerCase()} AND is_active = 1
      LIMIT 1
    `;

    const row = rows[0] as DbUserRow | undefined;
    if (!row) {
      return NextResponse.json(
        { error: "ไม่พบผู้ใช้งานในระบบ" },
        { status: 404 }
      );
    }

    if (row.password && row.password !== "") {
      return NextResponse.json(
        { error: "บัญชีนี้ตั้งรหัสผ่านไปแล้ว กรุณาเข้าสู่ระบบตามปกติ" },
        { status: 400 }
      );
    }

    await sql`
      UPDATE users SET password = ${newPassword} WHERE id = ${row.id}
    `;

    const user: User = {
      id: row.id,
      username: row.username,
      name: row.name,
      phone: row.phone,
      role: row.role,
      avatar_color: row.avatar_color,
      is_active: row.is_active,
      created_at: row.created_at,
    };

    const response = NextResponse.json({ user });
    response.cookies.set(getSessionCookieName(), String(user.id), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch (err) {
    console.error("Set password error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถตั้งรหัสผ่านได้" },
      { status: 500 }
    );
  }
}
