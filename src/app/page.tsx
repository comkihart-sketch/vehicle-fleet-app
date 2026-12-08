"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Car,
  LogIn,
  MapPin,
  Gauge,
  CalendarClock,
  KeyRound,
  ArrowLeft,
} from "lucide-react";

interface PendingSetupUser {
  id: number;
  username: string;
  name: string;
  role: "ADMIN" | "DRIVER";
}

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // First-time password setup state
  const [setupUser, setSetupUser] = useState<PendingSetupUser | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data) => {
        if (data.user) {
          router.replace(data.user.role === "ADMIN" ? "/admin" : "/driver");
        }
      })
      .catch(() => {});
  }, [router]);

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "เข้าสู่ระบบไม่สำเร็จ");
        setLoading(false);
        return;
      }

      if (data.requirePasswordSetup && data.user) {
        setSetupUser(data.user);
        setNewPassword("");
        setConfirmPassword("");
        setLoading(false);
        return;
      }

      router.push(data.user.role === "ADMIN" ? "/admin" : "/driver");
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
      setLoading(false);
    }
  }

  async function handleSetPasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!setupUser) return;
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/set-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: setupUser.username,
          newPassword,
          confirmPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "ตั้งรหัสผ่านไม่สำเร็จ");
        setLoading(false);
        return;
      }
      router.push(data.user.role === "ADMIN" ? "/admin" : "/driver");
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-5 bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Left branding panel */}
        <div className="lg:col-span-2 bg-gradient-to-b from-blue-700 to-indigo-900 text-white p-8 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2.5 bg-white/15 backdrop-blur px-3.5 py-2 rounded-xl mb-6">
              <Car className="w-6 h-6 text-sky-300" />
              <span className="font-bold tracking-wide text-sm">
                VEHICLE DEPT.
              </span>
            </div>
            <h1 className="text-2xl font-bold leading-snug mb-3">
              ระบบบริหารจัดการ
              <br />
              แผนกยานยนต์
            </h1>
            <p className="text-blue-100 text-sm leading-relaxed">
              ควบคุมแผนการเดินรถ ติดตามพิกัดตำแหน่งรถ
              และบันทึกเลขไมล์ 3 ขั้นตอนครบจบในที่เดียว
            </p>
          </div>

          <div className="mt-8 space-y-3 text-sm text-blue-100">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-white/10">
                <CalendarClock className="w-4 h-4 text-sky-300" />
              </div>
              <span>หัวหน้าแผนกจัดตารางเดินรถและมอบหมายงาน</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-white/10">
                <MapPin className="w-4 h-4 text-emerald-300" />
              </div>
              <span>เรียกดูตำแหน่งรถและตรวจสอบเส้นทางย้อนหลัง</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-white/10">
                <Gauge className="w-4 h-4 text-amber-300" />
              </div>
              <span>พนักงานบันทึกเลขไมล์ ออก → ถึง → กลับ</span>
            </div>

            <div className="pt-4">
              <Link
                href="/board"
                className="w-full py-2.5 px-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold flex items-center justify-center gap-2 transition"
              >
                <CalendarClock className="w-4 h-4 text-sky-300" />
                ดูตารางเดินรถวันนี้ (ไม่ต้องเข้าสู่ระบบ)
              </Link>
            </div>
          </div>
        </div>

        {/* Right login / first-time password setup panel */}
        <div className="lg:col-span-3 p-8 flex flex-col justify-center">
          {setupUser ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setSetupUser(null);
                  setError("");
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 mb-4 w-fit cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                ย้อนกลับ
              </button>

              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold w-fit mb-3">
                <KeyRound className="w-3.5 h-3.5" />
                เข้าใช้งานครั้งแรก
              </div>

              <h2 className="text-xl font-bold text-slate-900 mb-1">
                ตั้งรหัสผ่านใหม่
              </h2>
              <p className="text-sm text-slate-500 mb-6">
                สวัสดีคุณ{" "}
                <strong className="text-slate-800">{setupUser.name}</strong>{" "}
                (รหัส <span className="font-mono">{setupUser.username}</span>){" "}
                กรุณาตั้งรหัสผ่านส่วนตัวสำหรับใช้เข้าสู่ระบบในครั้งถัดไป
              </p>

              <form onSubmit={handleSetPasswordSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    รหัสผ่านใหม่ (อย่างน้อย 4 ตัวอักษร) *
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="ตั้งรหัสผ่านใหม่"
                    minLength={4}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    ยืนยันรหัสผ่านใหม่ *
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
                    minLength={4}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                    required
                  />
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  {loading
                    ? "กำลังบันทึกรหัสผ่าน..."
                    : "บันทึกรหัสผ่านและเข้าสู่ระบบ"}
                </button>
              </form>
            </>
          ) : (
            <>
              <h2 className="text-xl font-bold text-slate-900 mb-1">
                เข้าสู่ระบบ
              </h2>
              <p className="text-sm text-slate-500 mb-6">
                พนักงานกรอกรหัส 4 ตัวท้าย (เข้าใช้งานครั้งแรกเว้นว่างรหัสผ่านเพื่อตั้งใหม่)
              </p>

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    รหัสล็อกอิน (รหัสพนักงาน 4 ตัวท้าย หรือ admin)
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="เช่น 0698 หรือ admin"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    รหัสผ่าน (Password)
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="เข้าใช้งานครั้งแรกเว้นว่างไว้ได้เลย"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  />
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  {loading ? "กำลังตรวจสอบ..." : "เข้าสู่ระบบ"}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
