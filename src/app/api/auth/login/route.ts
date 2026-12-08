import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionCookieName } from "@/lib/auth";
import type { User } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { username, password } = body as {
      username?: string;
      password?: string;
    };

    if (!username || !password) {
      return NextResponse.json(
        { error: "กรุณากรอกชื่อผู้ใช้และรหัสผ่าน" },
        { status: 400 }
      );
    }

    const sql = await getDb();
    const rows = await sql`
      SELECT id, username, name, phone, role, avatar_color, is_active, created_at
      FROM users
      WHERE username = ${username.trim()} AND password = ${password} AND is_active = 1
      LIMIT 1
    `;

    const user = rows[0] as User | undefined;
    if (!user) {
      return NextResponse.json(
        { error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" },
        { status: 401 }
      );
    }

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
