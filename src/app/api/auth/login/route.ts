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
    const { username, password } = body as {
      username?: string;
      password?: string;
    };

    if (!username || !username.trim()) {
      return NextResponse.json(
        { error: "กรุณากรอกรหัสล็อกอิน (Username)" },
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
        { error: "ไม่พบรหัสผู้ใช้งานนี้ในระบบ" },
        { status: 401 }
      );
    }

    // First-time login: password is empty -> prompt user to set a new password
    if (!row.password || row.password === "") {
      return NextResponse.json({
        requirePasswordSetup: true,
        user: {
          id: row.id,
          username: row.username,
          name: row.name,
          role: row.role,
        },
      });
    }

    // Normal login: verify password
    if (!password || row.password !== password) {
      return NextResponse.json(
        { error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" },
        { status: 401 }
      );
    }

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
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "เกิดข้อผิดพลาดในการเชื่อมต่อฐานข้อมูล" },
      { status: 500 }
    );
  }
}
