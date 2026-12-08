import { cookies } from "next/headers";
import { getDb } from "./db";
import type { User } from "./types";

const SESSION_COOKIE = "fleet_user_id";

export async function getSessionUser(): Promise<User | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  const userId = Number(raw);
  if (!Number.isInteger(userId) || userId <= 0) return null;

  const sql = await getDb();
  const rows = await sql`
    SELECT id, username, name, phone, role, avatar_color, is_active, created_at
    FROM users
    WHERE id = ${userId} AND is_active = 1
    LIMIT 1
  `;

  const user = rows[0] as User | undefined;
  return user ? { ...user } : null;
}

export function getSessionCookieName() {
  return SESSION_COOKIE;
}
