import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

let _sql: NeonQueryFunction<false, false> | null = null;
let _initPromise: Promise<void> | null = null;

export function getSql(): NeonQueryFunction<false, false> {
  if (!_sql) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) {
      throw new Error(
        "DATABASE_URL is not set. Please connect Neon Postgres in Vercel or set DATABASE_URL in .env.local"
      );
    }
    _sql = neon(url);
  }
  return _sql;
}

export function nowThaiDateTime(): string {
  // Always compute Asia/Bangkok (UTC+7), even on UTC servers like Vercel
  const now = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}-${pad(now.getUTCDate())} ${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())}:${pad(now.getUTCSeconds())}`;
}

export function todayThaiDate(): string {
  return nowThaiDateTime().slice(0, 10);
}

async function runInitSchema() {
  const sql = getSql();
  const now = nowThaiDateTime();

  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL CHECK(role IN ('ADMIN', 'DRIVER')),
      avatar_color TEXT NOT NULL DEFAULT '#2563eb',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS vehicles (
      id SERIAL PRIMARY KEY,
      plate_number TEXT UNIQUE NOT NULL,
      brand_model TEXT NOT NULL,
      fuel_type TEXT NOT NULL DEFAULT 'ดีเซล',
      current_odometer INTEGER NOT NULL DEFAULT 0,
      oil_change_interval INTEGER NOT NULL DEFAULT 10000,
      last_oil_change_odometer INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK(status IN ('AVAILABLE', 'IN_USE', 'MAINTENANCE')),
      tax_expiry TEXT NOT NULL DEFAULT '2027-06-30',
      insurance_expiry TEXT NOT NULL DEFAULT '2027-06-30',
      last_lat DOUBLE PRECISION,
      last_lng DOUBLE PRECISION,
      last_updated_at TEXT
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS trips (
      id SERIAL PRIMARY KEY,
      vehicle_id INTEGER NOT NULL REFERENCES vehicles(id),
      driver_id INTEGER NOT NULL REFERENCES users(id),
      created_by INTEGER NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      destination_name TEXT NOT NULL,
      destination_lat DOUBLE PRECISION,
      destination_lng DOUBLE PRECISION,
      requester_name TEXT NOT NULL DEFAULT '',
      scheduled_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PLANNED' CHECK(status IN ('PLANNED', 'DEPARTED', 'ARRIVED', 'COMPLETED', 'CANCELLED')),
      start_odometer INTEGER,
      arrive_odometer INTEGER,
      return_odometer INTEGER,
      total_distance INTEGER,
      notes TEXT,
      location_requested_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS trip_checkpoints (
      id SERIAL PRIMARY KEY,
      trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      checkpoint_type TEXT NOT NULL CHECK(checkpoint_type IN ('DEPART', 'ARRIVE', 'RETURN')),
      odometer_reading INTEGER NOT NULL,
      photo_data TEXT,
      lat DOUBLE PRECISION,
      lng DOUBLE PRECISION,
      note TEXT,
      recorded_at TEXT NOT NULL
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS location_logs (
      id SERIAL PRIMARY KEY,
      trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      vehicle_id INTEGER NOT NULL REFERENCES vehicles(id),
      driver_id INTEGER NOT NULL REFERENCES users(id),
      lat DOUBLE PRECISION NOT NULL,
      lng DOUBLE PRECISION NOT NULL,
      speed DOUBLE PRECISION DEFAULT 0,
      recorded_at TEXT NOT NULL
    )
  `;

  // Ensure initial Admin account exists if users table is empty
  const countRows = await sql`SELECT COUNT(*)::int AS cnt FROM users`;
  const cnt = Number(countRows[0]?.cnt ?? 0);
  if (cnt === 0) {
    const defaultPassword = process.env.ADMIN_DEFAULT_PASSWORD || "admin1234";
    await sql`
      INSERT INTO users (username, password, name, phone, role, avatar_color, created_at)
      VALUES ('admin', ${defaultPassword}, 'หัวหน้าแผนกยานยนต์', '', 'ADMIN', '#1e40af', ${now})
      ON CONFLICT (username) DO NOTHING
    `;
  }

  // Ensure real department staff exist (password blank -> set on first login)
  const initialStaff: Array<{
    username: string;
    name: string;
    role: "ADMIN" | "DRIVER";
    color: string;
  }> = [
    { username: "0175", name: "ธีรชัย ระมั่งทอง", role: "ADMIN", color: "#1e40af" },
    { username: "0698", name: "พชรพล สิงห์ลอ", role: "DRIVER", color: "#0284c7" },
    { username: "0047", name: "อภิชาติ สรวลสันต์", role: "DRIVER", color: "#d97706" },
    { username: "0092", name: "เสกสรรค์ คำสวรรค์", role: "DRIVER", color: "#7c3aed" },
    { username: "0011", name: "อัครศักดิ์ ศูนย์โศรก", role: "DRIVER", color: "#e11d48" },
  ];

  for (const s of initialStaff) {
    await sql`
      INSERT INTO users (username, password, name, phone, role, avatar_color, created_at)
      VALUES (${s.username}, '', ${s.name}, '', ${s.role}, ${s.color}, ${now})
      ON CONFLICT (username) DO UPDATE SET role = EXCLUDED.role, avatar_color = EXCLUDED.avatar_color
    `;
  }
}

export async function getDb() {
  if (!_initPromise) {
    _initPromise = runInitSchema().catch((err) => {
      _initPromise = null;
      throw err;
    });
  }
  await _initPromise;
  return getSql();
}
