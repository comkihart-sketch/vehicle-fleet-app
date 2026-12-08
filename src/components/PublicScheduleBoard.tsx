"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Car,
  Calendar,
  MapPin,
  Clock,
  RefreshCw,
  Search,
  User as UserIcon,
  CheckCircle2,
  Navigation,
  LogIn,
  LayoutGrid,
  List,
  Wrench,
} from "lucide-react";

interface PublicVehicle {
  id: number;
  plate_number: string;
  brand_model: string;
  fuel_type: string;
  status: "AVAILABLE" | "IN_USE" | "MAINTENANCE";
  last_updated_at: string | null;
}

interface PublicTrip {
  id: number;
  vehicle_id: number;
  title: string;
  destination_name: string;
  requester_name: string;
  scheduled_at: string;
  status: "PLANNED" | "DEPARTED" | "ARRIVED" | "COMPLETED";
  total_distance: number | null;
  notes: string | null;
  plate_number: string;
  brand_model: string;
  driver_name: string;
  driver_avatar_color: string;
}

const TRIP_STATUS_STYLE: Record<
  string,
  { label: string; badge: string; dot: string }
> = {
  PLANNED: {
    label: "รอออกเดินทาง",
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    dot: "bg-slate-400",
  },
  DEPARTED: {
    label: "กำลังเดินทาง",
    badge: "bg-blue-100 text-blue-700 border-blue-200",
    dot: "bg-blue-600",
  },
  ARRIVED: {
    label: "ถึงที่หมายแล้ว",
    badge: "bg-amber-100 text-amber-800 border-amber-200",
    dot: "bg-amber-500",
  },
  COMPLETED: {
    label: "กลับถึงสำนักงานแล้ว",
    badge: "bg-emerald-100 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-500",
  },
};

function getDateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatThaiFullDate(dateStr: string): string {
  if (dateStr === "ALL") return "แผนการเดินรถทั้งหมด";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString("th-TH", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function extractTime(scheduledAt: string): string {
  const m = scheduledAt.match(/(\d{2}:\d{2})/);
  return m ? `${m[1]} น.` : scheduledAt;
}

export default function PublicScheduleBoard() {
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    getDateOffset(0)
  );
  const [viewMode, setViewMode] = useState<"by-vehicle" | "timeline">(
    "by-vehicle"
  );
  const [search, setSearch] = useState("");
  const [vehicles, setVehicles] = useState<PublicVehicle[]>([]);
  const [trips, setTrips] = useState<PublicTrip[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState("");

  const fetchSchedule = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/public/schedule?date=${encodeURIComponent(selectedDate)}`
      );
      const data = await res.json();
      setVehicles(data.vehicles || []);
      setTrips(data.trips || []);
      setLastUpdated(
        new Date().toLocaleTimeString("th-TH", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    setLoading(true);
    fetchSchedule();
    const timer = setInterval(fetchSchedule, 30000);
    return () => clearInterval(timer);
  }, [fetchSchedule]);

  const filteredTrips = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return trips;
    return trips.filter(
      (t) =>
        t.plate_number.toLowerCase().includes(q) ||
        t.brand_model.toLowerCase().includes(q) ||
        t.destination_name.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.driver_name.toLowerCase().includes(q) ||
        t.requester_name.toLowerCase().includes(q)
    );
  }, [trips, search]);

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return vehicles;
    const matchedTripVehicleIds = new Set(
      filteredTrips.map((t) => t.vehicle_id)
    );
    return vehicles.filter(
      (v) =>
        v.plate_number.toLowerCase().includes(q) ||
        v.brand_model.toLowerCase().includes(q) ||
        matchedTripVehicleIds.has(v.id)
    );
  }, [vehicles, filteredTrips, search]);

  const stats = useMemo(() => {
    const inTransit = trips.filter(
      (t) => t.status === "DEPARTED" || t.status === "ARRIVED"
    ).length;
    const planned = trips.filter((t) => t.status === "PLANNED").length;
    const completed = trips.filter((t) => t.status === "COMPLETED").length;
    const availableCars = vehicles.filter(
      (v) => v.status === "AVAILABLE"
    ).length;
    return { inTransit, planned, completed, availableCars };
  }, [trips, vehicles]);

  return (
    <div className="min-h-screen bg-slate-100">
      {/* Top Public Header */}
      <header className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white shadow-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center">
              <Car className="w-6 h-6 text-sky-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-bold text-lg leading-tight">
                  ตารางแผนการเดินรถ แผนกยานยนต์
                </h1>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  สาธารณะ • ไม่ต้องเข้าสู่ระบบ
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {formatThaiFullDate(selectedDate)} • อัปเดตอัตโนมัติทุก 30 วิ (ล่าสุด{" "}
                {lastUpdated || "..."})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchSchedule}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              รีเฟรช
            </button>
            <Link
              href="/"
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <LogIn className="w-3.5 h-3.5" />
              เข้าสู่ระบบ (Admin / คนขับ)
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Quick Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
              <Navigation className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-slate-500">กำลังวิ่งงานอยู่</div>
              <div className="text-2xl font-bold text-slate-900">
                {stats.inTransit}{" "}
                <span className="text-xs font-normal text-slate-500">งาน</span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-slate-500">แผนรอออกเดินทาง</div>
              <div className="text-2xl font-bold text-slate-900">
                {stats.planned}{" "}
                <span className="text-xs font-normal text-slate-500">งาน</span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
              <Car className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-slate-500">รถว่างพร้อมใช้ตอนนี้</div>
              <div className="text-2xl font-bold text-slate-900">
                {stats.availableCars}{" "}
                <span className="text-xs font-normal text-slate-500">
                  / {vehicles.length} คัน
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-slate-500">กลับถึงสำนักงานแล้ว</div>
              <div className="text-2xl font-bold text-slate-900">
                {stats.completed}{" "}
                <span className="text-xs font-normal text-slate-500">งาน</span>
              </div>
            </div>
          </div>
        </div>

        {/* Filter Bar: Date Picker + Search + View Switch */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setSelectedDate(getDateOffset(0))}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                selectedDate === getDateOffset(0)
                  ? "bg-blue-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              วันนี้
            </button>
            <button
              onClick={() => setSelectedDate(getDateOffset(1))}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                selectedDate === getDateOffset(1)
                  ? "bg-blue-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              พรุ่งนี้
            </button>
            <button
              onClick={() => setSelectedDate("ALL")}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                selectedDate === "ALL"
                  ? "bg-blue-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              ทั้งหมด
            </button>

            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <input
                type="date"
                value={selectedDate === "ALL" ? getDateOffset(0) : selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="text-xs bg-transparent focus:outline-none text-slate-700"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 flex-1 sm:flex-initial justify-end">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาทะเบียนรถ, จุดหมาย, คนขับ..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              <button
                onClick={() => setViewMode("by-vehicle")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === "by-vehicle"
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                ดูรายคัน
              </button>
              <button
                onClick={() => setViewMode("timeline")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === "timeline"
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                <List className="w-3.5 h-3.5" />
                ดูตามเวลา
              </button>
            </div>
          </div>
        </div>

        {/* Main Content */}
        {loading ? (
          <div className="bg-white rounded-2xl p-12 text-center text-slate-500 text-sm border border-slate-200">
            กำลังโหลดตารางการเดินรถ...
          </div>
        ) : viewMode === "by-vehicle" ? (
          /* VIEW 1: GROUPED BY VEHICLE */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredVehicles.map((vehicle) => {
              const vTrips = filteredTrips.filter(
                (t) => t.vehicle_id === vehicle.id
              );
              const isMaintenance = vehicle.status === "MAINTENANCE";
              const isInUse = vehicle.status === "IN_USE";

              return (
                <div
                  key={vehicle.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col"
                >
                  {/* Vehicle Header */}
                  <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-base text-slate-900 flex items-center gap-2">
                        <Car className="w-4 h-4 text-blue-600 shrink-0" />
                        {vehicle.plate_number}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {vehicle.brand_model} • {vehicle.fuel_type}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0 ${
                        isMaintenance
                          ? "bg-rose-100 text-rose-700"
                          : isInUse
                          ? "bg-blue-100 text-blue-700"
                          : "bg-emerald-100 text-emerald-700"
                      }`}
                    >
                      {isMaintenance
                        ? "ซ่อมบำรุง"
                        : isInUse
                        ? "กำลังวิ่งงาน"
                        : "ว่างพร้อมใช้"}
                    </span>
                  </div>

                  {/* Trips for this vehicle */}
                  <div className="p-4 flex-1">
                    {isMaintenance && vTrips.length === 0 ? (
                      <div className="py-6 text-center text-rose-500 text-xs flex flex-col items-center gap-1.5">
                        <Wrench className="w-6 h-6 opacity-70" />
                        <span>รถอยู่ระหว่างการซ่อมบำรุง</span>
                      </div>
                    ) : vTrips.length === 0 ? (
                      <div className="py-6 text-center text-slate-400 text-xs flex flex-col items-center gap-1">
                        <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                        <span className="font-medium text-slate-600">
                          ไม่มีแผนวิ่งงานในวันที่เลือก
                        </span>
                        <span>จอดว่างอยู่ที่สำนักงานใหญ่</span>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {vTrips.map((trip) => {
                          const st = TRIP_STATUS_STYLE[trip.status];
                          return (
                            <div
                              key={trip.id}
                              className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-blue-700 flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5" />
                                  {extractTime(trip.scheduled_at)}
                                </span>
                                <span
                                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${st.badge}`}
                                >
                                  {st.label}
                                </span>
                              </div>

                              <div className="font-bold text-sm text-slate-900 flex items-start gap-1.5">
                                <MapPin className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                                <span>{trip.destination_name}</span>
                              </div>

                              <div className="text-xs text-slate-600 pl-5">
                                ภารกิจ: {trip.title}
                              </div>

                              <div className="pt-1.5 border-t border-slate-200/70 flex items-center justify-between text-[11px] text-slate-500">
                                <span className="flex items-center gap-1 font-medium text-slate-700">
                                  <UserIcon className="w-3 h-3 text-slate-400" />
                                  คนขับ: {trip.driver_name}
                                </span>
                                {trip.requester_name && (
                                  <span className="truncate max-w-[130px]">
                                    ผู้ขอ: {trip.requester_name}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* VIEW 2: TIMELINE / TABLE */
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {filteredTrips.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-sm">
                ไม่พบแผนการเดินรถในวันที่เลือก
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-3.5 px-4">เวลาออกเดินทาง</th>
                      <th className="py-3.5 px-4">ทะเบียนรถ / รุ่น</th>
                      <th className="py-3.5 px-4">จุดหมายปลายทาง / ภารกิจ</th>
                      <th className="py-3.5 px-4">พนักงานขับรถ</th>
                      <th className="py-3.5 px-4">ผู้ขอใช้รถ</th>
                      <th className="py-3.5 px-4">สถานะ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredTrips.map((trip) => {
                      const st = TRIP_STATUS_STYLE[trip.status];
                      return (
                        <tr key={trip.id} className="hover:bg-slate-50/80">
                          <td className="py-3.5 px-4 whitespace-nowrap font-semibold text-blue-700">
                            {selectedDate === "ALL"
                              ? trip.scheduled_at
                              : extractTime(trip.scheduled_at)}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900">
                              {trip.plate_number}
                            </div>
                            <div className="text-xs text-slate-500">
                              {trip.brand_model}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                              {trip.destination_name}
                            </div>
                            <div className="text-xs text-slate-500 pl-5">
                              {trip.title}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-medium text-slate-800 whitespace-nowrap">
                            {trip.driver_name}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600">
                            {trip.requester_name || "-"}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`text-xs font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap ${st.badge}`}
                            >
                              {st.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
