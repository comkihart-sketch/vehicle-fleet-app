"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Car,
  LogOut,
  MapPin,
  Gauge,
  Camera,
  CheckCircle2,
  Navigation,
  Clock,
  History,
  Briefcase,
  Radio,
  AlertCircle,
  RefreshCw,
  Calendar,
  Flag,
  Home,
  X,
  Lock,
  Image as ImageIcon,
} from "lucide-react";
import {
  OFFICE_HQ,
  type CheckpointType,
  type Trip,
  type User,
} from "@/lib/types";

function compressImageToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const maxW = 720;
        const scale = Math.min(1, maxW / img.width);
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function getBrowserCoords(): Promise<{
  lat: number;
  lng: number;
  speed: number;
} | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          speed: pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 0,
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 4000, maximumAge: 10000 }
    );
  });
}

function getLocalDateKey(dateStr?: string): string {
  if (dateStr) {
    const m = dateStr.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
  }
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function isTravelDayReached(scheduledAt: string): boolean {
  const tripDate = getLocalDateKey(scheduledAt);
  const today = getLocalDateKey();
  return tripDate <= today;
}

function formatThaiDateShort(scheduledAt: string): {
  dateLabel: string;
  timeLabel: string;
  isToday: boolean;
  isFuture: boolean;
} {
  const tripDate = getLocalDateKey(scheduledAt);
  const today = getLocalDateKey();
  const timeMatch = scheduledAt.match(/(\d{2}:\d{2})/);
  const timeLabel = timeMatch ? `${timeMatch[1]} น.` : "";

  if (tripDate === today) {
    return { dateLabel: "วันนี้", timeLabel, isToday: true, isFuture: false };
  }
  const isFuture = tripDate > today;
  const [y, m, d] = tripDate.split("-");
  const thaiMonths = [
    "ม.ค.",
    "ก.พ.",
    "มี.ค.",
    "เม.ย.",
    "พ.ค.",
    "มิ.ย.",
    "ก.ค.",
    "ส.ค.",
    "ก.ย.",
    "ต.ค.",
    "พ.ย.",
    "ธ.ค.",
  ];
  const monthName = thaiMonths[Number(m) - 1] || m;
  const buddhistYear = Number(y) + 543;
  return {
    dateLabel: `${Number(d)} ${monthName} ${String(buddhistYear).slice(-2)}`,
    timeLabel,
    isToday: false,
    isFuture,
  };
}

export default function DriverDashboard({
  currentUser,
}: {
  currentUser: User;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"jobs" | "history">("jobs");
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [gpsStatus, setGpsStatus] = useState<string>("");
  const [toast, setToast] = useState<string | null>(null);

  // Modal state for recording odometer + photo
  const [modalTrip, setModalTrip] = useState<Trip | null>(null);
  const [modalStep, setModalStep] = useState<CheckpointType>("DEPART");
  const [odometer, setOdometer] = useState("");
  const [note, setNote] = useState("");
  const [photoData, setPhotoData] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const fetchTrips = useCallback(async () => {
    try {
      const res = await fetch("/api/trips?details=1");
      if (res.status === 401) {
        router.replace("/");
        return;
      }
      const data = await res.json();
      setTrips(data.trips || []);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchTrips();
  }, [fetchTrips]);

  const activeJobs = useMemo(
    () =>
      trips.filter(
        (t) =>
          t.status === "DEPARTED" ||
          t.status === "ARRIVED" ||
          t.status === "PLANNED"
      ),
    [trips]
  );

  const runningTrip = useMemo(
    () =>
      trips.find((t) => t.status === "DEPARTED" || t.status === "ARRIVED") ||
      null,
    [trips]
  );

  const completedTrips = useMemo(
    () => trips.filter((t) => t.status === "COMPLETED"),
    [trips]
  );

  // On-demand GPS: do NOT poll GPS continuously (saves battery).
  // Only check lightweight ping-check endpoint; trigger GPS once when Admin requests it.
  useEffect(() => {
    if (!runningTrip) return;

    let busy = false;
    const checkAdminRequest = async () => {
      if (busy) return;
      try {
        const res = await fetch("/api/trips/ping-check");
        if (!res.ok) return;
        const data = await res.json();
        if (!data.pendingTripId) return;

        busy = true;
        const coords = await getBrowserCoords();
        const fallbackLat = runningTrip.vehicle_lat ?? OFFICE_HQ.lat;
        const fallbackLng = runningTrip.vehicle_lng ?? OFFICE_HQ.lng;
        const payload = coords ?? {
          lat: fallbackLat,
          lng: fallbackLng,
          speed: 0,
        };

        const postRes = await fetch(
          `/api/trips/${data.pendingTripId}/location`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        );
        if (postRes.ok) {
          setGpsStatus(
            `หัวหน้าเรียกดูตำแหน่ง • ส่งพิกัดแล้วเมื่อ ${new Date().toLocaleTimeString("th-TH")}`
          );
          fetchTrips();
        }
      } finally {
        busy = false;
      }
    };

    checkAdminRequest();
    const interval = setInterval(checkAdminRequest, 5000);
    return () => clearInterval(interval);
  }, [runningTrip?.id, runningTrip?.status, fetchTrips]);

  function openStepModal(trip: Trip, step: CheckpointType) {
    setModalTrip(trip);
    setModalStep(step);
    setModalError(null);
    setNote("");
    setPhotoData(null);

    if (step === "DEPART") {
      setOdometer(trip.vehicle_odometer ? String(trip.vehicle_odometer) : "");
    } else if (step === "ARRIVE") {
      setOdometer(trip.start_odometer ? String(trip.start_odometer + 15) : "");
    } else {
      setOdometer(
        trip.arrive_odometer ? String(trip.arrive_odometer + 15) : ""
      );
    }
  }

  async function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const b64 = await compressImageToBase64(file);
      setPhotoData(b64);
    } catch {
      setModalError("ไม่สามารถอ่านไฟล์รูปภาพได้");
    }
  }

  async function handleSubmitCheckpoint(e: React.FormEvent) {
    e.preventDefault();
    if (!modalTrip) return;

    setSubmitting(true);
    setModalError(null);

    try {
      const coords = await getBrowserCoords();
      const res = await fetch(`/api/trips/${modalTrip.id}/checkpoint`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checkpoint_type: modalStep,
          odometer_reading: Number(odometer),
          photo_data: photoData,
          lat: coords?.lat ?? null,
          lng: coords?.lng ?? null,
          note: note.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error || "บันทึกข้อมูลไม่สำเร็จ");
        setSubmitting(false);
        return;
      }

      const messages: Record<CheckpointType, string> = {
        DEPART: "เริ่มเดินทางเรียบร้อย! ระบบกำลังแชร์พิกัดให้หัวหน้าแผนก",
        ARRIVE: "บันทึกถึงที่หมายและเลขไมล์เรียบร้อยแล้ว",
        RETURN: "บันทึกกลับถึงที่ทำงานและปิดงานเรียบร้อยแล้ว ขอบคุณครับ!",
      };
      setModalTrip(null);
      setToast(messages[modalStep]);
      setTimeout(() => setToast(null), 5000);
      await fetchTrips();
    } catch {
      setModalError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
  }

  const modalConfig = useMemo(() => {
    if (modalStep === "DEPART") {
      return {
        title: "เริ่มเดินทาง (ก่อนออกรถ)",
        subtitle: "กรอกเลขไมล์หน้าปัดและถ่ายรูปก่อนออกจากสำนักงาน",
        btnText: "ยืนยันเริ่มเดินทาง",
        btnClass: "bg-blue-600 hover:bg-blue-700",
        hint: modalTrip?.vehicle_odometer
          ? `เลขไมล์ล่าสุดของรถคันนี้: ${modalTrip.vehicle_odometer.toLocaleString()} กม.`
          : "",
      };
    }
    if (modalStep === "ARRIVE") {
      return {
        title: "บันทึกถึงที่หมาย",
        subtitle: "กรอกเลขไมล์และถ่ายรูปหน้าปัดเมื่อถึงจุดหมายปลายทาง",
        btnText: "ยืนยันถึงที่หมายแล้ว",
        btnClass: "bg-amber-600 hover:bg-amber-700",
        hint: modalTrip?.start_odometer
          ? `เลขไมล์ก่อนออกเดินทาง: ${modalTrip.start_odometer.toLocaleString()} กม.`
          : "",
      };
    }
    return {
      title: "กลับถึงที่ทำงาน (จบงาน)",
      subtitle: "กรอกเลขไมล์และถ่ายรูปหน้าปัดเมื่อนำรถกลับถึงสำนักงาน",
      btnText: "ยืนยันกลับถึงที่ทำงาน",
      btnClass: "bg-emerald-600 hover:bg-emerald-700",
      hint: modalTrip?.arrive_odometer
        ? `เลขไมล์เมื่อถึงที่หมาย: ${modalTrip.arrive_odometer.toLocaleString()} กม.`
        : "",
    };
  }, [modalStep, modalTrip]);

  const previewDistance = useMemo(() => {
    const val = Number(odometer);
    if (!modalTrip || !Number.isFinite(val) || val <= 0) return null;
    if (modalStep === "ARRIVE" && modalTrip.start_odometer) {
      const d = val - modalTrip.start_odometer;
      return d >= 0 ? `ระยะทางขาไป: ${d.toLocaleString()} กม.` : null;
    }
    if (modalStep === "RETURN" && modalTrip.start_odometer) {
      const total = val - modalTrip.start_odometer;
      return total >= 0 ? `ระยะทางรวมทั้งทริป: ${total.toLocaleString()} กม.` : null;
    }
    return null;
  }, [modalTrip, modalStep, odometer]);

  return (
    <div className="min-h-screen bg-slate-100 pb-20">
      {/* Header */}
      <header className="bg-blue-700 text-white sticky top-0 z-30 shadow-md">
        <div className="max-w-lg mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-full border-2 border-white/40 flex items-center justify-center font-bold text-base"
              style={{ backgroundColor: currentUser.avatar_color }}
            >
              {currentUser.name.charAt(0)}
            </div>
            <div>
              <div className="font-bold text-sm leading-tight">
                {currentUser.name}
              </div>
              <div className="text-[11px] text-blue-100">
                พนักงานขับรถ • แผนกยานยนต์
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchTrips}
              className="p-2 rounded-lg bg-white/15 hover:bg-white/25 transition cursor-pointer"
              title="รีเฟรชงาน"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={handleLogout}
              className="p-2 rounded-lg bg-white/15 hover:bg-rose-600 transition cursor-pointer"
              title="ออกจากระบบ"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 py-5 space-y-4">
        {/* Success Toast */}
        {toast && (
          <div className="p-3.5 rounded-2xl bg-emerald-600 text-white text-xs font-semibold flex items-center gap-2 shadow-md">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {/* Active Live GPS Banner */}
        {runningTrip && (
          <div className="bg-slate-900 text-white rounded-2xl p-3.5 flex items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-2.5 min-w-0">
              <Radio className="w-5 h-5 text-emerald-400 animate-pulse shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-emerald-300">
                  โหมดประหยัดแบต ({runningTrip.plate_number})
                </div>
                <div className="text-[11px] text-slate-300 truncate">
                  {gpsStatus || "ดึง GPS เฉพาะตอนเช็คอิน หรือเมื่อหัวหน้ากดเรียกดู"}
                </div>
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-2xl p-8 text-center text-slate-500 text-sm">
            กำลังโหลดการ์ดงานของคุณ...
          </div>
        ) : tab === "jobs" ? (
          <>
            <div className="flex items-center justify-between px-1">
              <h2 className="font-bold text-slate-900 text-sm">
                การ์ดงานที่ได้รับมอบหมาย ({activeJobs.length})
              </h2>
              <span className="text-xs text-slate-500">
                จากหัวหน้าแผนกยานยนต์
              </span>
            </div>

            {activeJobs.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 shadow-sm">
                <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
                <h3 className="font-bold text-slate-900 text-base">
                  ยังไม่มีการ์ดงานที่รอดำเนินการ
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  เมื่อหัวหน้าแผนกออกแผนการเดินรถให้คุณ การ์ดงานจะแสดงที่นี่ทันที
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {activeJobs.map((trip) => {
                  const dateInfo = formatThaiDateShort(trip.scheduled_at);
                  const canStartToday = isTravelDayReached(trip.scheduled_at);
                  const isRunning =
                    trip.status === "DEPARTED" || trip.status === "ARRIVED";

                  return (
                    <div
                      key={trip.id}
                      className={`bg-white rounded-2xl border shadow-sm overflow-hidden transition ${
                        isRunning
                          ? "border-blue-400 ring-1 ring-blue-200"
                          : "border-slate-200"
                      }`}
                    >
                      {/* Card Top Status Strip */}
                      <div
                        className={`px-4 py-2.5 flex items-center justify-between text-xs font-semibold ${
                          trip.status === "DEPARTED"
                            ? "bg-blue-600 text-white"
                            : trip.status === "ARRIVED"
                            ? "bg-amber-500 text-white"
                            : dateInfo.isToday
                            ? "bg-sky-50 text-sky-800 border-b border-sky-100"
                            : "bg-slate-100 text-slate-600 border-b border-slate-200"
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>
                            {trip.status === "DEPARTED"
                              ? "กำลังเดินทางไปที่หมาย"
                              : trip.status === "ARRIVED"
                              ? "ถึงที่หมายแล้ว • รอเดินทางกลับ"
                              : dateInfo.isToday
                              ? `แผนเดินทางวันนี้ • ${dateInfo.timeLabel}`
                              : `แผนล่วงหน้า: ${dateInfo.dateLabel} • ${dateInfo.timeLabel}`}
                          </span>
                        </div>
                        <span className="opacity-90">งาน #{trip.id}</span>
                      </div>

                      {/* Card Body */}
                      <div className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-bold text-base text-slate-900 leading-snug">
                            {trip.title}
                          </h3>
                          <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-bold shrink-0">
                            {trip.plate_number}
                          </span>
                        </div>

                        <div className="space-y-1.5 text-xs text-slate-600">
                          <div className="flex items-start gap-2 text-sm text-slate-800">
                            <MapPin className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                            <span className="font-medium">
                              {trip.destination_name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Car className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>
                              {trip.brand_model} (ไมล์ล่าสุด{" "}
                              {trip.vehicle_odometer?.toLocaleString() ?? 0}{" "}
                              กม.)
                            </span>
                          </div>
                          {trip.requester_name && (
                            <div className="flex items-center gap-2">
                              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>
                                ผู้ขอใช้รถ:{" "}
                                <strong className="text-slate-700">
                                  {trip.requester_name}
                                </strong>
                              </span>
                            </div>
                          )}
                        </div>

                        {trip.notes && (
                          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                            <strong>หมายเหตุ:</strong> {trip.notes}
                          </div>
                        )}

                        {/* 3-Point Mileage Progress Pills */}
                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-center">
                          {[
                            {
                              label: "1. ไมล์ออก",
                              val: trip.start_odometer,
                              hasPhoto: trip.checkpoints?.some(
                                (c) =>
                                  c.checkpoint_type === "DEPART" && c.photo_data
                              ),
                            },
                            {
                              label: "2. ไมล์ถึง",
                              val: trip.arrive_odometer,
                              hasPhoto: trip.checkpoints?.some(
                                (c) =>
                                  c.checkpoint_type === "ARRIVE" && c.photo_data
                              ),
                            },
                            {
                              label: "3. ไมล์กลับ",
                              val: trip.return_odometer,
                              hasPhoto: trip.checkpoints?.some(
                                (c) =>
                                  c.checkpoint_type === "RETURN" && c.photo_data
                              ),
                            },
                          ].map((p) => (
                            <div
                              key={p.label}
                              className={`p-2 rounded-xl border text-[11px] ${
                                p.val !== null
                                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                                  : "bg-slate-50 border-slate-200 text-slate-400"
                              }`}
                            >
                              <div className="font-semibold flex items-center justify-center gap-1">
                                {p.val !== null && "✓"}
                                {p.label}
                                {p.hasPhoto && (
                                  <ImageIcon className="w-3 h-3 text-emerald-600" />
                                )}
                              </div>
                              <div className="font-mono font-bold mt-0.5">
                                {p.val !== null
                                  ? p.val.toLocaleString()
                                  : "-"}
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Action Button based on Card Status & Travel Day */}
                        <div className="pt-1">
                          {trip.status === "PLANNED" && canStartToday && (
                            <button
                              type="button"
                              onClick={() => openStepModal(trip, "DEPART")}
                              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition cursor-pointer"
                            >
                              <Navigation className="w-4 h-4" />
                              เริ่มเดินทาง (บันทึกเลขไมล์ + ถ่ายรูป)
                            </button>
                          )}

                          {trip.status === "PLANNED" && !canStartToday && (
                            <div className="space-y-2">
                              <div className="w-full py-2.5 px-3 rounded-xl bg-slate-100 text-slate-500 text-xs font-semibold flex items-center justify-center gap-2 border border-slate-200">
                                <Lock className="w-3.5 h-3.5" />
                                ปุ่มเริ่มเดินทางจะเปิดใช้งานในวันที่{" "}
                                {dateInfo.dateLabel}
                              </div>
                            </div>
                          )}

                          {trip.status === "DEPARTED" && (
                            <button
                              type="button"
                              onClick={() => openStepModal(trip, "ARRIVE")}
                              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition cursor-pointer"
                            >
                              <Flag className="w-4 h-4" />
                              ถึงที่หมายแล้ว (บันทึกเลขไมล์ + ถ่ายรูป)
                            </button>
                          )}

                          {trip.status === "ARRIVED" && (
                            <button
                              type="button"
                              onClick={() => openStepModal(trip, "RETURN")}
                              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition cursor-pointer"
                            >
                              <Home className="w-4 h-4" />
                              กลับถึงที่ทำงาน (บันทึกไมล์ + จบงาน)
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          /* HISTORY TAB */
          <div className="space-y-3">
            <h2 className="font-bold text-slate-900 text-sm px-1">
              ประวัติการวิ่งงานที่เสร็จสิ้น ({completedTrips.length} งาน)
            </h2>
            {completedTrips.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 text-center text-slate-400 text-sm border border-slate-200">
                ยังไม่มีประวัติการเดินทางที่จบงานแล้ว
              </div>
            ) : (
              completedTrips.map((t) => (
                <div
                  key={t.id}
                  className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-slate-900">
                        {t.title}
                      </div>
                      <div className="text-xs text-slate-500">
                        {t.destination_name}
                      </div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold shrink-0">
                      {t.total_distance?.toLocaleString() ?? 0} กม.
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-center text-xs">
                    <div>
                      <div className="text-slate-400 text-[11px]">ไมล์ออก</div>
                      <div className="font-mono font-semibold text-slate-700">
                        {t.start_odometer?.toLocaleString() ?? "-"}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400 text-[11px]">ไมล์ถึง</div>
                      <div className="font-mono font-semibold text-slate-700">
                        {t.arrive_odometer?.toLocaleString() ?? "-"}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400 text-[11px]">ไมล์กลับ</div>
                      <div className="font-mono font-semibold text-slate-700">
                        {t.return_odometer?.toLocaleString() ?? "-"}
                      </div>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400 flex justify-between pt-1">
                    <span>รถ: {t.plate_number}</span>
                    <span>จบงาน: {t.updated_at}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </main>

      {/* Bottom Sheet / Modal for Recording Odometer & Taking Photo */}
      {modalTrip && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto">
            <div className="p-4 border-b border-slate-100 flex items-start justify-between gap-3 sticky top-0 bg-white z-10">
              <div>
                <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                  <Gauge className="w-5 h-5 text-blue-600" />
                  {modalConfig.title}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {modalTrip.title} • {modalTrip.plate_number}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalTrip(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitCheckpoint} className="p-5 space-y-4">
              {/* Odometer Input */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  1. กรอกเลขไมล์หน้าปัดรถ (กม.) *
                </label>
                {modalConfig.hint && (
                  <p className="text-[11px] text-slate-500 mb-1.5">
                    {modalConfig.hint}
                  </p>
                )}
                <input
                  type="number"
                  inputMode="numeric"
                  required
                  value={odometer}
                  onChange={(e) => setOdometer(e.target.value)}
                  placeholder="กรอกตัวเลขบนหน้าปัดไมล์"
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-2xl font-mono font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
                {previewDistance && (
                  <p className="text-xs font-semibold text-emerald-700 mt-1.5">
                    ✓ {previewDistance}
                  </p>
                )}
              </div>

              {/* Camera / Photo Capture */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  2. ถ่ายรูปหน้าปัดเลขไมล์
                </label>

                {photoData ? (
                  <div className="space-y-2">
                    <img
                      src={photoData}
                      alt="รูปถ่ายเลขไมล์"
                      className="w-full h-44 object-cover rounded-xl border border-slate-200"
                    />
                    <label className="flex items-center justify-center gap-2 w-full py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer">
                      <Camera className="w-4 h-4" />
                      ถ่ายรูปใหม่ / เปลี่ยนรูป
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handlePhotoChange}
                        className="hidden"
                      />
                    </label>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center gap-2 w-full py-7 px-4 rounded-2xl border-2 border-dashed border-blue-300 bg-blue-50/50 hover:bg-blue-50 text-blue-700 cursor-pointer transition">
                    <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
                      <Camera className="w-6 h-6 text-blue-600" />
                    </div>
                    <div className="text-sm font-bold">
                      แตะเพื่อเปิดกล้องถ่ายรูปเลขไมล์
                    </div>
                    <div className="text-[11px] text-blue-500">
                      รองรับกล้องมือถือ หรือเลือกภาพจากเครื่อง
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoChange}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {/* Optional Note */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  หมายเหตุเพิ่มเติม (ถ้ามี)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="เช่น ตรวจสภาพรถเรียบร้อย, เติมน้ำมันแล้ว"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              {modalError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {modalError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className={`w-full py-3.5 rounded-xl text-white font-bold text-base shadow-md flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer ${modalConfig.btnClass}`}
              >
                <CheckCircle2 className="w-5 h-5" />
                {submitting ? "กำลังบันทึกข้อมูล..." : modalConfig.btnText}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Bottom Mobile Navigation */}
      <nav className="fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 z-30">
        <div className="max-w-lg mx-auto grid grid-cols-2">
          <button
            onClick={() => setTab("jobs")}
            className={`py-3 flex flex-col items-center gap-1 text-xs font-semibold transition cursor-pointer ${
              tab === "jobs" ? "text-blue-600" : "text-slate-400"
            }`}
          >
            <Briefcase className="w-5 h-5" />
            การ์ดงานของฉัน ({activeJobs.length})
          </button>
          <button
            onClick={() => setTab("history")}
            className={`py-3 flex flex-col items-center gap-1 text-xs font-semibold transition cursor-pointer ${
              tab === "history" ? "text-blue-600" : "text-slate-400"
            }`}
          >
            <History className="w-5 h-5" />
            ประวัติของฉัน ({completedTrips.length})
          </button>
        </div>
      </nav>
    </div>
  );
}
