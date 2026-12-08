"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Car,
  MapPin,
  CalendarPlus,
  History,
  Users,
  LogOut,
  RefreshCw,
  Navigation,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Download,
  X,
  Plus,
  Eye,
  Gauge,
  Phone,
  Ban,
  LocateFixed,
  Loader2,
  Bell,
  Droplets,
  FileText,
  ShieldAlert,
  Pencil,
} from "lucide-react";
import type { Trip, User, Vehicle } from "@/lib/types";
import { getVehicleAlerts } from "@/lib/alerts";

const FleetMap = dynamic(() => import("@/components/FleetMap"), {
  ssr: false,
  loading: () => (
    <div className="h-[460px] rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 text-sm">
      กำลังโหลดแผนที่...
    </div>
  ),
});

const PRESET_DESTINATIONS = [
  { name: "ศูนย์ราชการแจ้งวัฒนะ", lat: 13.8819, lng: 100.5653 },
  { name: "ท่าอากาศยานสุวรรณภูมิ", lat: 13.69, lng: 100.7501 },
  { name: "ท่าอากาศยานดอนเมือง", lat: 13.9126, lng: 100.6067 },
  { name: "นิคมอุตสาหกรรมบางชัน", lat: 13.7944, lng: 100.7031 },
  { name: "เมกาบางนา / บางนา-ตราด", lat: 13.6462, lng: 100.68 },
  { name: "นิคมอุตสาหกรรมอมตะซิตี้ ชลบุรี", lat: 13.4285, lng: 101.0033 },
  { name: "เซ็นทรัลเวิลด์ / ราชประสงค์", lat: 13.7466, lng: 100.5393 },
];

const STATUS_BADGE: Record<
  string,
  { label: string; className: string }
> = {
  PLANNED: {
    label: "รอออกเดินทาง",
    className: "bg-slate-100 text-slate-700 border-slate-200",
  },
  DEPARTED: {
    label: "กำลังเดินทางไปที่หมาย",
    className: "bg-blue-100 text-blue-700 border-blue-200",
  },
  ARRIVED: {
    label: "ถึงที่หมายแล้ว",
    className: "bg-amber-100 text-amber-800 border-amber-200",
  },
  COMPLETED: {
    label: "กลับถึงที่ทำงาน (จบงาน)",
    className: "bg-emerald-100 text-emerald-700 border-emerald-200",
  },
  CANCELLED: {
    label: "ยกเลิก",
    className: "bg-red-100 text-red-700 border-red-200",
  },
};

const VEHICLE_STATUS_BADGE: Record<
  string,
  { label: string; className: string }
> = {
  AVAILABLE: {
    label: "ว่างพร้อมใช้",
    className: "bg-emerald-100 text-emerald-700",
  },
  IN_USE: {
    label: "กำลังใช้งาน",
    className: "bg-blue-100 text-blue-700",
  },
  MAINTENANCE: {
    label: "ซ่อมบำรุง",
    className: "bg-rose-100 text-rose-700",
  },
};

type AdminTab = "live" | "dispatch" | "history" | "fleet";

export default function AdminDashboard({ currentUser }: { currentUser: User }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<AdminTab>("live");
  const [trips, setTrips] = useState<Trip[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLiveTrip, setSelectedLiveTrip] = useState<Trip | null>(null);
  const [detailModalTrip, setDetailModalTrip] = useState<Trip | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<string>("");
  const [requestingLocId, setRequestingLocId] = useState<number | null>(null);

  // Filters for history
  const [filterDriver, setFilterDriver] = useState<string>("");
  const [filterStatus, setFilterStatus] = useState<string>("ALL");

  // Create Trip Form
  const [tripForm, setTripForm] = useState({
    vehicle_id: "",
    driver_id: "",
    title: "",
    destination_name: "",
    destination_lat: "13.7466",
    destination_lng: "100.5393",
    requester_name: "",
    scheduled_at: new Date(Date.now() + 30 * 60000).toISOString().slice(0, 16),
    notes: "",
  });
  const [tripMsg, setTripMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Add Vehicle / User forms
  const [newVehicle, setNewVehicle] = useState({
    plate_number: "",
    brand_model: "",
    fuel_type: "ดีเซล",
    current_odometer: "",
    oil_change_interval: "10000",
    last_oil_change_odometer: "",
    tax_expiry: "2027-12-31",
    insurance_expiry: "2027-12-31",
  });
  const [editingVehicle, setEditingVehicle] = useState<{
    id: number;
    current_odometer: string;
    oil_change_interval: string;
    last_oil_change_odometer: string;
    tax_expiry: string;
    insurance_expiry: string;
  } | null>(null);
  const [showAlertsPanel, setShowAlertsPanel] = useState(true);
  const [showAddVehicleModal, setShowAddVehicleModal] = useState(false);
  const [addVehicleError, setAddVehicleError] = useState("");
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [addUserError, setAddUserError] = useState("");
  const [newUser, setNewUser] = useState({
    username: "",
    password: "1234",
    name: "",
    phone: "",
    role: "DRIVER",
  });
  const [fleetMsg, setFleetMsg] = useState<string>("");

  const fetchAll = useCallback(async () => {
    try {
      const [tripsRes, vehiclesRes, usersRes] = await Promise.all([
        fetch("/api/trips?details=1"),
        fetch("/api/vehicles"),
        fetch("/api/users"),
      ]);
      if (tripsRes.status === 401) {
        router.replace("/");
        return;
      }
      const [tData, vData, uData] = await Promise.all([
        tripsRes.json(),
        vehiclesRes.json(),
        usersRes.json(),
      ]);
      setTrips(tData.trips || []);
      setVehicles(vData.vehicles || []);
      setUsers(uData.users || []);
      setLastRefreshed(
        new Date().toLocaleTimeString("th-TH", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );

      // Refresh selected trip if open
      setSelectedLiveTrip((prev) =>
        prev ? (tData.trips || []).find((x: Trip) => x.id === prev.id) || null : null
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchAll();
    const timer = setInterval(fetchAll, 10000);
    return () => clearInterval(timer);
  }, [fetchAll]);

  const drivers = useMemo(
    () => users.filter((u) => u.role === "DRIVER"),
    [users]
  );

  const activeTrips = useMemo(
    () => trips.filter((t) => t.status === "DEPARTED" || t.status === "ARRIVED"),
    [trips]
  );

  const plannedTrips = useMemo(
    () => trips.filter((t) => t.status === "PLANNED"),
    [trips]
  );

  const completedTrips = useMemo(
    () => trips.filter((t) => t.status === "COMPLETED"),
    [trips]
  );

  const totalKmCompleted = useMemo(
    () => completedTrips.reduce((sum, t) => sum + (t.total_distance || 0), 0),
    [completedTrips]
  );

  const vehicleAlerts = useMemo(() => getVehicleAlerts(vehicles), [vehicles]);

  const filteredHistory = useMemo(() => {
    return trips.filter((t) => {
      if (filterDriver && String(t.driver_id) !== filterDriver) return false;
      if (filterStatus !== "ALL" && t.status !== filterStatus) return false;
      return true;
    });
  }, [trips, filterDriver, filterStatus]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
  }

  async function handleCreateTrip(e: React.FormEvent) {
    e.preventDefault();
    setTripMsg(null);
    const res = await fetch("/api/trips", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(tripForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setTripMsg({ type: "err", text: data.error || "สร้างแผนไม่สำเร็จ" });
      return;
    }
    setTripMsg({ type: "ok", text: "สร้างแผนการเดินรถและมอบหมายงานเรียบร้อยแล้ว" });
    setTripForm((prev) => ({
      ...prev,
      title: "",
      destination_name: "",
      requester_name: "",
      notes: "",
    }));
    fetchAll();
  }

  async function handleRequestLocation(tripId: number) {
    setRequestingLocId(tripId);
    try {
      await fetch(`/api/trips/${tripId}/location-request`, {
        method: "POST",
      });
      await fetchAll();
      setTimeout(() => fetchAll(), 3500);
      setTimeout(() => fetchAll(), 7000);
    } finally {
      setRequestingLocId(null);
    }
  }

  async function handleCancelTrip(tripId: number) {
    if (!confirm("ยืนยันการยกเลิกแผนเดินรถนี้?")) return;
    await fetch(`/api/trips/${tripId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "CANCELLED" }),
    });
    fetchAll();
  }

  async function handleAddVehicle(e: React.FormEvent) {
    e.preventDefault();
    setFleetMsg("");
    setAddVehicleError("");
    const res = await fetch("/api/vehicles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newVehicle),
    });
    const data = await res.json();
    if (!res.ok) {
      setAddVehicleError(data.error || "เพิ่มรถไม่สำเร็จ");
      return;
    }
    setNewVehicle({
      plate_number: "",
      brand_model: "",
      fuel_type: "ดีเซล",
      current_odometer: "",
      oil_change_interval: "10000",
      last_oil_change_odometer: "",
      tax_expiry: "2027-12-31",
      insurance_expiry: "2027-12-31",
    });
    setShowAddVehicleModal(false);
    setFleetMsg("เพิ่มข้อมูลรถเรียบร้อยแล้ว");
    fetchAll();
  }

  async function handleMarkOilChanged(v: Vehicle) {
    setFleetMsg("");
    await fetch("/api/vehicles", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: v.id,
        last_oil_change_odometer: v.current_odometer,
      }),
    });
    setFleetMsg(
      `บันทึกเปลี่ยนน้ำมันเครื่องรถ ${v.plate_number} ที่เลขไมล์ ${v.current_odometer.toLocaleString()} กม. เรียบร้อยแล้ว`
    );
    fetchAll();
  }

  async function handleSaveVehicleEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingVehicle) return;
    setFleetMsg("");
    await fetch("/api/vehicles", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editingVehicle),
    });
    setEditingVehicle(null);
    setFleetMsg("อัปเดตข้อมูลบำรุงรักษารถเรียบร้อยแล้ว");
    fetchAll();
  }

  async function handleToggleVehicleStatus(v: Vehicle) {
    const nextStatus = v.status === "MAINTENANCE" ? "AVAILABLE" : "MAINTENANCE";
    await fetch("/api/vehicles", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: v.id, status: nextStatus }),
    });
    fetchAll();
  }

  async function handleAddUser(e: React.FormEvent) {
    e.preventDefault();
    setFleetMsg("");
    setAddUserError("");
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newUser),
    });
    const data = await res.json();
    if (!res.ok) {
      setAddUserError(data.error || "เพิ่มพนักงานไม่สำเร็จ");
      return;
    }
    setNewUser({
      username: "",
      password: "1234",
      name: "",
      phone: "",
      role: "DRIVER",
    });
    setShowAddUserModal(false);
    setFleetMsg("เพิ่มบัญชีพนักงานเรียบร้อยแล้ว");
    fetchAll();
  }

  function exportHistoryCSV() {
    const headers = [
      "รหัสงาน",
      "หัวข้องาน",
      "จุดหมาย",
      "ทะเบียนรถ",
      "พนักงานขับรถ",
      "กำหนดการ",
      "สถานะ",
      "ไมล์ออก",
      "ไมล์ถึงที่หมาย",
      "ไมล์กลับ",
      "ระยะทางรวม(กม.)",
    ];
    const rows = filteredHistory.map((t) => [
      t.id,
      `"${t.title}"`,
      `"${t.destination_name}"`,
      `"${t.plate_number || ""}"`,
      `"${t.driver_name || ""}"`,
      `"${t.scheduled_at}"`,
      STATUS_BADGE[t.status]?.label || t.status,
      t.start_odometer ?? "",
      t.arrive_odometer ?? "",
      t.return_odometer ?? "",
      t.total_distance ?? "",
    ]);
    const csvContent =
      "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fleet-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Top Navbar */}
      <header className="bg-slate-900 text-white sticky top-0 z-30 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center">
              <Car className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-base leading-tight">
                ศูนย์ควบคุมแผนกยานยนต์
              </h1>
              <p className="text-[11px] text-slate-400">
                Admin Dashboard • อัปเดตล่าสุด {lastRefreshed || "..."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/board"
              target="_blank"
              className="px-3 py-1.5 rounded-lg bg-sky-600/90 hover:bg-sky-600 text-xs font-semibold text-white transition"
            >
              บอร์ดตารางเดินรถ
            </Link>
            <button
              onClick={fetchAll}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
              title="รีเฟรชข้อมูล"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <div className="hidden sm:flex items-center gap-2 bg-slate-800 px-3 py-1.5 rounded-lg">
              <div
                className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white"
                style={{ backgroundColor: currentUser.avatar_color }}
              >
                {currentUser.name.charAt(0)}
              </div>
              <span className="text-xs font-medium">{currentUser.name}</span>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-600 text-xs font-semibold transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ออกจากระบบ</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="bg-slate-800/80 border-t border-slate-700/70">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex gap-1 overflow-x-auto">
            {[
              { id: "live", label: "ติดตามรถเรียลไทม์", icon: MapPin, badge: activeTrips.length },
              { id: "dispatch", label: "จัดแผนการเดินรถ", icon: CalendarPlus, badge: plannedTrips.length },
              { id: "history", label: "ประวัติการเดินทาง", icon: History },
              {
                id: "fleet",
                label: "จัดการรถ & พนักงาน",
                icon: Users,
                badge: vehicleAlerts.length,
                badgeColor: vehicleAlerts.some((a) => a.severity === "CRITICAL")
                  ? "bg-rose-600"
                  : "bg-amber-500",
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as AdminTab)}
                  className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 whitespace-nowrap transition cursor-pointer ${
                    isActive
                      ? "border-sky-400 text-white"
                      : "border-transparent text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span
                      className={`px-1.5 py-0.5 text-[11px] rounded-full text-white font-semibold ${
                        "badgeColor" in tab && tab.badgeColor
                          ? tab.badgeColor
                          : "bg-blue-600"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1">
        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
              <Navigation className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500">กำลังวิ่งงานอยู่</p>
              <p className="text-2xl font-bold text-slate-900">
                {activeTrips.length}{" "}
                <span className="text-xs font-normal text-slate-500">คัน</span>
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
              <Car className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500">รถว่างพร้อมใช้งาน</p>
              <p className="text-2xl font-bold text-slate-900">
                {vehicles.filter((v) => v.status === "AVAILABLE").length}{" "}
                <span className="text-xs font-normal text-slate-500">
                  / {vehicles.length} คัน
                </span>
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500">แผนรอออกเดินทาง</p>
              <p className="text-2xl font-bold text-slate-900">
                {plannedTrips.length}{" "}
                <span className="text-xs font-normal text-slate-500">งาน</span>
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
              <Gauge className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500">ระยะทางสะสม (จบงาน)</p>
              <p className="text-2xl font-bold text-slate-900">
                {totalKmCompleted.toLocaleString()}{" "}
                <span className="text-xs font-normal text-slate-500">กม.</span>
              </p>
            </div>
          </div>
        </div>

        {/* Maintenance & Document Alerts Banner */}
        {vehicleAlerts.length > 0 && (
          <div className="mb-6 bg-white rounded-2xl border border-rose-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 bg-gradient-to-r from-rose-50 to-amber-50 border-b border-rose-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-rose-600 shrink-0" />
                <span className="font-bold text-sm text-rose-950">
                  แจ้งเตือนบำรุงรักษาและเอกสารรถ ({vehicleAlerts.length} รายการ)
                </span>
              </div>
              <div className="flex items-center gap-2">
                {activeTab !== "fleet" && (
                  <button
                    onClick={() => setActiveTab("fleet")}
                    className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    ไปหน้าจัดการรถ →
                  </button>
                )}
                <button
                  onClick={() => setShowAlertsPanel((p) => !p)}
                  className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  {showAlertsPanel ? "ซ่อน" : "แสดง"}
                </button>
              </div>
            </div>
            {showAlertsPanel && (
              <div className="p-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {vehicleAlerts.map((alert) => {
                  const isCrit = alert.severity === "CRITICAL";
                  return (
                    <div
                      key={alert.id}
                      onClick={() => setActiveTab("fleet")}
                      className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer transition ${
                        isCrit
                          ? "bg-rose-50/70 border-rose-200 hover:border-rose-400"
                          : "bg-amber-50/70 border-amber-200 hover:border-amber-400"
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          isCrit
                            ? "bg-rose-100 text-rose-600"
                            : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {alert.category === "OIL" ? (
                          <Droplets className="w-4 h-4" />
                        ) : alert.category === "TAX" ? (
                          <FileText className="w-4 h-4" />
                        ) : (
                          <ShieldAlert className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-xs text-slate-900">
                            {alert.plateNumber}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              isCrit
                                ? "bg-rose-600 text-white"
                                : "bg-amber-500 text-white"
                            }`}
                          >
                            {alert.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          {alert.detail}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-2xl p-12 text-center text-slate-500 border border-slate-200">
            กำลังโหลดข้อมูลแผนกยานยนต์...
          </div>
        ) : (
          <>
            {/* TAB 1: LIVE TRACKING */}
            {activeTab === "live" && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <h2 className="font-bold text-slate-900 flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-blue-600" />
                        แผนที่ติดตามตำแหน่งรถแบบเรียลไทม์
                      </h2>
                      <p className="text-xs text-slate-500">
                        {selectedLiveTrip
                          ? `กำลังโฟกัสเส้นทาง: ${selectedLiveTrip.plate_number} (${selectedLiveTrip.driver_name})`
                          : "แสดงตำแหน่งรถทุกคันที่กำลังปฏิบัติงานนอกสถานที่"}
                      </p>
                    </div>
                    {selectedLiveTrip && (
                      <button
                        onClick={() => setSelectedLiveTrip(null)}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer"
                      >
                        ดูรถทุกคัน
                      </button>
                    )}
                  </div>

                  <FleetMap
                    vehicles={vehicles}
                    activeTrips={activeTrips}
                    selectedTrip={selectedLiveTrip}
                    onSelectTrip={(t) => setSelectedLiveTrip(t)}
                  />

                  <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-600">
                    <span className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-full bg-blue-600 inline-block" />
                      กำลังเดินทางไปที่หมาย
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-full bg-amber-500 inline-block" />
                      ถึงที่หมายแล้ว (รอเดินทางกลับ)
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-full bg-red-500 inline-block" />
                      จุดหมายปลายทาง
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded bg-slate-900 inline-block" />
                      HQ สำนักงานใหญ่
                    </span>
                  </div>
                </div>

                {/* Right Sidebar: Active Trips */}
                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-col">
                  <h3 className="font-bold text-slate-900 mb-3 flex items-center justify-between">
                    <span>พนักงานที่กำลังขับรถอยู่</span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                      {activeTrips.length} คัน
                    </span>
                  </h3>

                  {activeTrips.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center py-12 text-slate-400">
                      <CheckCircle2 className="w-10 h-10 mb-2 text-emerald-400" />
                      <p className="text-sm font-medium text-slate-600">
                        ไม่มีรถออกปฏิบัติงานในขณะนี้
                      </p>
                      <p className="text-xs mt-1">
                        รถทุกคันจอดอยู่ที่สำนักงานใหญ่
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3 overflow-y-auto max-h-[460px] pr-1">
                      {activeTrips.map((trip) => {
                        const isSelected = selectedLiveTrip?.id === trip.id;
                        const badge = STATUS_BADGE[trip.status];
                        return (
                          <div
                            key={trip.id}
                            onClick={() =>
                              setSelectedLiveTrip(isSelected ? null : trip)
                            }
                            className={`p-3.5 rounded-xl border transition cursor-pointer ${
                              isSelected
                                ? "border-blue-500 bg-blue-50/70 ring-1 ring-blue-500"
                                : "border-slate-200 hover:border-blue-300 bg-slate-50/50"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <div className="flex items-center gap-2">
                                <div
                                  className="w-8 h-8 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0"
                                  style={{
                                    backgroundColor:
                                      trip.driver_avatar_color || "#2563eb",
                                  }}
                                >
                                  {trip.driver_name?.charAt(0)}
                                </div>
                                <div>
                                  <div className="font-semibold text-sm text-slate-900">
                                    {trip.driver_name}
                                  </div>
                                  <div className="text-xs text-slate-500">
                                    {trip.plate_number} • {trip.brand_model}
                                  </div>
                                </div>
                              </div>
                              <span
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            </div>

                            <div className="text-xs text-slate-700 space-y-1 mt-2 pl-10">
                              <div className="flex items-center gap-1.5">
                                <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                <span className="truncate font-medium">
                                  {trip.destination_name}
                                </span>
                              </div>
                              <div className="flex items-center gap-3 text-slate-500">
                                <span>
                                  ไมล์ออก:{" "}
                                  <strong className="text-slate-700">
                                    {trip.start_odometer?.toLocaleString() ?? "-"}
                                  </strong>
                                </span>
                                {trip.arrive_odometer && (
                                  <span>
                                    ไมล์ถึง:{" "}
                                    <strong className="text-slate-700">
                                      {trip.arrive_odometer.toLocaleString()}
                                    </strong>
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center justify-between pt-2 gap-2">
                                <span className="text-[11px] text-slate-400">
                                  GPS ล่าสุด: {trip.vehicle_last_updated || "-"}
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={
                                      requestingLocId === trip.id ||
                                      Boolean(trip.location_requested_at)
                                    }
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleRequestLocation(trip.id);
                                    }}
                                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer ${
                                      trip.location_requested_at ||
                                      requestingLocId === trip.id
                                        ? "bg-amber-100 text-amber-800"
                                        : "bg-blue-600 hover:bg-blue-700 text-white"
                                    }`}
                                  >
                                    {trip.location_requested_at ||
                                    requestingLocId === trip.id ? (
                                      <>
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                        รอพิกัด...
                                      </>
                                    ) : (
                                      <>
                                        <LocateFixed className="w-3 h-3" />
                                        เรียกดูตำแหน่ง
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setDetailModalTrip(trip);
                                    }}
                                    className="text-blue-600 hover:underline font-medium flex items-center gap-1 cursor-pointer"
                                  >
                                    <Eye className="w-3 h-3" /> ดูข้อมูล
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: DISPATCH / TRIP PLANNING */}
            {activeTab === "dispatch" && (
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
                {/* Create Trip Form */}
                <div className="lg:col-span-2 bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                  <h2 className="font-bold text-slate-900 mb-1 flex items-center gap-2">
                    <CalendarPlus className="w-5 h-5 text-blue-600" />
                    สร้างแผนการเดินรถใหม่
                  </h2>
                  <p className="text-xs text-slate-500 mb-4">
                    มอบหมายรถและคนขับ งานจะไปแสดงบนมือถือของพนักงานทันที
                  </p>

                  <form onSubmit={handleCreateTrip} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        หัวข้องาน / ภารกิจ *
                      </label>
                      <input
                        type="text"
                        required
                        value={tripForm.title}
                        onChange={(e) =>
                          setTripForm({ ...tripForm, title: e.target.value })
                        }
                        placeholder="เช่น ส่งเอกสารลูกค้า, รับผู้บริหารสนามบิน"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          เลือกพนักงานขับรถ *
                        </label>
                        <select
                          required
                          value={tripForm.driver_id}
                          onChange={(e) =>
                            setTripForm({
                              ...tripForm,
                              driver_id: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        >
                          <option value="">-- เลือกคนขับ --</option>
                          {drivers.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          เลือกรถที่ใช้งาน *
                        </label>
                        <select
                          required
                          value={tripForm.vehicle_id}
                          onChange={(e) =>
                            setTripForm({
                              ...tripForm,
                              vehicle_id: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        >
                          <option value="">-- เลือกรถ --</option>
                          {vehicles
                            .filter((v) => v.status !== "MAINTENANCE")
                            .map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.plate_number} ({v.brand_model})
                                {v.status === "IN_USE" ? " [กำลังใช้งาน]" : ""}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        จุดหมายปลายทาง *
                      </label>
                      <input
                        type="text"
                        required
                        value={tripForm.destination_name}
                        onChange={(e) =>
                          setTripForm({
                            ...tripForm,
                            destination_name: e.target.value,
                          })
                        }
                        placeholder="ระบุชื่อสถานที่ปลายทาง"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {PRESET_DESTINATIONS.slice(0, 4).map((p) => (
                          <button
                            key={p.name}
                            type="button"
                            onClick={() =>
                              setTripForm({
                                ...tripForm,
                                destination_name: p.name,
                                destination_lat: String(p.lat),
                                destination_lng: String(p.lng),
                              })
                            }
                            className="text-[11px] px-2 py-1 rounded-lg bg-slate-100 hover:bg-blue-100 hover:text-blue-700 text-slate-600 transition cursor-pointer"
                          >
                            + {p.name}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          กำหนดออกเดินทาง *
                        </label>
                        <input
                          type="datetime-local"
                          required
                          value={tripForm.scheduled_at}
                          onChange={(e) =>
                            setTripForm({
                              ...tripForm,
                              scheduled_at: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          ผู้ขอใช้รถ / แผนก
                        </label>
                        <input
                          type="text"
                          value={tripForm.requester_name}
                          onChange={(e) =>
                            setTripForm({
                              ...tripForm,
                              requester_name: e.target.value,
                            })
                          }
                          placeholder="เช่น ฝ่ายขาย"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        หมายเหตุเพิ่มเติม
                      </label>
                      <textarea
                        rows={2}
                        value={tripForm.notes}
                        onChange={(e) =>
                          setTripForm({ ...tripForm, notes: e.target.value })
                        }
                        placeholder="รายละเอียดผู้โดยสาร เอกสารที่ต้องนำไป ฯลฯ"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    {tripMsg && (
                      <div
                        className={`p-3 rounded-xl text-xs font-medium ${
                          tripMsg.type === "ok"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-red-50 text-red-700 border border-red-200"
                        }`}
                      >
                        {tripMsg.text}
                      </div>
                    )}

                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      บันทึกและจ่ายงานเดินรถ
                    </button>
                  </form>
                </div>

                {/* Scheduled & Active Queue */}
                <div className="lg:col-span-3 bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                  <h3 className="font-bold text-slate-900 mb-4">
                    ตารางแผนการเดินรถปัจจุบัน (รอออก / กำลังปฏิบัติงาน)
                  </h3>
                  <div className="space-y-3">
                    {trips
                      .filter(
                        (t) =>
                          t.status === "PLANNED" ||
                          t.status === "DEPARTED" ||
                          t.status === "ARRIVED"
                      )
                      .map((trip) => {
                        const badge = STATUS_BADGE[trip.status];
                        return (
                          <div
                            key={trip.id}
                            className="p-4 rounded-xl border border-slate-200 hover:border-slate-300 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-slate-900 text-sm">
                                  {trip.title}
                                </span>
                                <span
                                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${badge.className}`}
                                >
                                  {badge.label}
                                </span>
                              </div>
                              <div className="text-xs text-slate-600 flex items-center gap-1.5">
                                <MapPin className="w-3.5 h-3.5 text-rose-500" />
                                {trip.destination_name}
                              </div>
                              <div className="text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                                <span>
                                  คนขับ: <strong>{trip.driver_name}</strong>
                                </span>
                                <span>
                                  รถ: <strong>{trip.plate_number}</strong>
                                </span>
                                <span>กำหนดการ: {trip.scheduled_at}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                onClick={() => setDetailModalTrip(trip)}
                                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                              >
                                ดูข้อมูล
                              </button>
                              {trip.status === "PLANNED" && (
                                <button
                                  onClick={() => handleCancelTrip(trip.id)}
                                  className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-medium text-rose-700 flex items-center gap-1 cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" /> ยกเลิก
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: TRIP HISTORY */}
            {activeTab === "history" && (
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                  <div>
                    <h2 className="font-bold text-slate-900">
                      ประวัติการเดินรถและบันทึกเลขไมล์ย้อนหลัง
                    </h2>
                    <p className="text-xs text-slate-500">
                      ตรวจสอบได้ว่าพนักงานแต่ละคนไปไหนมาบ้าง เลขไมล์ทั้ง 3 จุด และเส้นทางบนแผนที่
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={filterDriver}
                      onChange={(e) => setFilterDriver(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                    >
                      <option value="">พนักงานทุกคน</option>
                      {drivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={filterStatus}
                      onChange={(e) => setFilterStatus(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                    >
                      <option value="ALL">ทุกสถานะ</option>
                      <option value="COMPLETED">จบงานแล้ว</option>
                      <option value="DEPARTED">กำลังเดินทาง</option>
                      <option value="ARRIVED">ถึงที่หมายแล้ว</option>
                      <option value="PLANNED">รอออกเดินทาง</option>
                      <option value="CANCELLED">ยกเลิก</option>
                    </select>
                    <button
                      onClick={exportHistoryCSV}
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Export CSV
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50">
                        <th className="py-3 px-3 rounded-tl-xl">งาน / จุดหมาย</th>
                        <th className="py-3 px-3">คนขับ / รถ</th>
                        <th className="py-3 px-3">สถานะ</th>
                        <th className="py-3 px-3 text-right">ไมล์ออก</th>
                        <th className="py-3 px-3 text-right">ไมล์ถึง</th>
                        <th className="py-3 px-3 text-right">ไมล์กลับ</th>
                        <th className="py-3 px-3 text-right">ระยะทางรวม</th>
                        <th className="py-3 px-3 rounded-tr-xl text-center">เส้นทาง</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredHistory.map((t) => {
                        const badge = STATUS_BADGE[t.status];
                        return (
                          <tr key={t.id} className="hover:bg-slate-50/80">
                            <td className="py-3 px-3">
                              <div className="font-semibold text-slate-900">
                                {t.title}
                              </div>
                              <div className="text-xs text-slate-500">
                                {t.destination_name}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {t.scheduled_at}
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <div className="font-medium text-slate-800">
                                {t.driver_name}
                              </div>
                              <div className="text-xs text-slate-500">
                                {t.plate_number}
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-xs">
                              {t.start_odometer?.toLocaleString() ?? "-"}
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-xs">
                              {t.arrive_odometer?.toLocaleString() ?? "-"}
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-xs">
                              {t.return_odometer?.toLocaleString() ?? "-"}
                            </td>
                            <td className="py-3 px-3 text-right font-semibold text-emerald-700">
                              {t.total_distance !== null
                                ? `${t.total_distance.toLocaleString()} กม.`
                                : "-"}
                            </td>
                            <td className="py-3 px-3 text-center">
                              <button
                                onClick={() => setDetailModalTrip(t)}
                                className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" /> ดูเส้นทาง
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 4: FLEET & STAFF */}
            {activeTab === "fleet" && (
              <div className="space-y-6">
                {fleetMsg && (
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-sm font-medium">
                    {fleetMsg}
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Vehicles */}
                  <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <h2 className="font-bold text-slate-900 flex items-center gap-2">
                        <Car className="w-5 h-5 text-blue-600" />
                        รายการยานพาหนะในแผนก ({vehicles.length} คัน)
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          setAddVehicleError("");
                          setShowAddVehicleModal(true);
                        }}
                        className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        เพิ่มรถคันใหม่
                      </button>
                    </div>

                    <div className="space-y-3">
                      {vehicles.map((v) => {
                        const st = VEHICLE_STATUS_BADGE[v.status];
                        const vAlerts = vehicleAlerts.filter(
                          (a) => a.vehicleId === v.id
                        );
                        const nextOilOdo =
                          (v.last_oil_change_odometer ?? 0) +
                          (v.oil_change_interval || 10000);
                        const isEditing = editingVehicle?.id === v.id;

                        return (
                          <div
                            key={v.id}
                            className={`p-3.5 rounded-xl border space-y-2 ${
                              vAlerts.some((a) => a.severity === "CRITICAL")
                                ? "border-rose-300 bg-rose-50/30"
                                : vAlerts.length > 0
                                ? "border-amber-300 bg-amber-50/20"
                                : "border-slate-200"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-bold text-sm text-slate-900 flex items-center gap-2 flex-wrap">
                                  {v.plate_number}
                                  <span
                                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${st.className}`}
                                  >
                                    {st.label}
                                  </span>
                                </div>
                                <div className="text-xs text-slate-500 mt-0.5">
                                  {v.brand_model} • เชื้อเพลิง: {v.fuel_type}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingVehicle(
                                      isEditing
                                        ? null
                                        : {
                                            id: v.id,
                                            current_odometer: String(
                                              v.current_odometer
                                            ),
                                            oil_change_interval: String(
                                              v.oil_change_interval || 10000
                                            ),
                                            last_oil_change_odometer: String(
                                              v.last_oil_change_odometer ?? 0
                                            ),
                                            tax_expiry: v.tax_expiry,
                                            insurance_expiry:
                                              v.insurance_expiry || "2027-12-31",
                                          }
                                    )
                                  }
                                  className="px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-[11px] font-medium text-slate-700 flex items-center gap-1 cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" /> แก้ไข
                                </button>
                                {v.status !== "IN_USE" && (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleVehicleStatus(v)}
                                    className="px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-[11px] font-medium text-slate-700 cursor-pointer"
                                  >
                                    {v.status === "MAINTENANCE"
                                      ? "เปิดใช้งาน"
                                      : "แจ้งซ่อม"}
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Maintenance Metrics Grid */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                              <div>
                                <div className="text-slate-400">ไมล์ปัจจุบัน</div>
                                <div className="font-mono font-bold text-slate-800">
                                  {v.current_odometer.toLocaleString()} กม.
                                </div>
                              </div>
                              <div>
                                <div className="text-slate-400">
                                  น้ำมันเครื่อง (ทุก{" "}
                                  {(v.oil_change_interval || 10000).toLocaleString()} กม.)
                                </div>
                                <div className="font-mono font-bold text-slate-800">
                                  รอบหน้า {nextOilOdo.toLocaleString()} กม.
                                </div>
                              </div>
                              <div>
                                <div className="text-slate-400">ต่อภาษี</div>
                                <div className="font-semibold text-slate-800">
                                  {v.tax_expiry || "-"}
                                </div>
                              </div>
                              <div>
                                <div className="text-slate-400">ประกันหมด</div>
                                <div className="font-semibold text-slate-800">
                                  {v.insurance_expiry || "-"}
                                </div>
                              </div>
                            </div>

                            {/* Per-vehicle alert tags + quick reset oil */}
                            {vAlerts.length > 0 && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <div className="flex flex-wrap gap-1.5">
                                  {vAlerts.map((a) => (
                                    <span
                                      key={a.id}
                                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                        a.severity === "CRITICAL"
                                          ? "bg-rose-100 text-rose-700"
                                          : "bg-amber-100 text-amber-800"
                                      }`}
                                    >
                                      {a.title}: {a.detail}
                                    </span>
                                  ))}
                                </div>
                                {vAlerts.some((a) => a.category === "OIL") && (
                                  <button
                                    type="button"
                                    onClick={() => handleMarkOilChanged(v)}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                                  >
                                    <Droplets className="w-3 h-3" />
                                    เปลี่ยนน้ำมันเครื่องแล้ว
                                  </button>
                                )}
                              </div>
                            )}

                            {/* Inline Edit Maintenance Form */}
                            {isEditing && editingVehicle && (
                              <form
                                onSubmit={handleSaveVehicleEdit}
                                className="pt-2.5 mt-2 border-t border-slate-200 space-y-2.5"
                              >
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                                  <div>
                                    <label className="block text-[10px] text-slate-500 mb-0.5">
                                      ไมล์ปัจจุบัน (กม.)
                                    </label>
                                    <input
                                      type="number"
                                      value={editingVehicle.current_odometer}
                                      onChange={(e) =>
                                        setEditingVehicle({
                                          ...editingVehicle,
                                          current_odometer: e.target.value,
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] text-slate-500 mb-0.5">
                                      เปลี่ยนน้ำมันทุก (กม.)
                                    </label>
                                    <input
                                      type="number"
                                      value={editingVehicle.oil_change_interval}
                                      onChange={(e) =>
                                        setEditingVehicle({
                                          ...editingVehicle,
                                          oil_change_interval: e.target.value,
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] text-slate-500 mb-0.5">
                                      ไมล์เปลี่ยนครั้งล่าสุด
                                    </label>
                                    <input
                                      type="number"
                                      value={
                                        editingVehicle.last_oil_change_odometer
                                      }
                                      onChange={(e) =>
                                        setEditingVehicle({
                                          ...editingVehicle,
                                          last_oil_change_odometer:
                                            e.target.value,
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] text-slate-500 mb-0.5">
                                      วันครบกำหนดต่อภาษี
                                    </label>
                                    <input
                                      type="date"
                                      value={editingVehicle.tax_expiry}
                                      onChange={(e) =>
                                        setEditingVehicle({
                                          ...editingVehicle,
                                          tax_expiry: e.target.value,
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] text-slate-500 mb-0.5">
                                      วันหมดอายุประกันภัย
                                    </label>
                                    <input
                                      type="date"
                                      value={editingVehicle.insurance_expiry}
                                      onChange={(e) =>
                                        setEditingVehicle({
                                          ...editingVehicle,
                                          insurance_expiry: e.target.value,
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                                    />
                                  </div>
                                </div>
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingVehicle(null)}
                                    className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-medium cursor-pointer"
                                  >
                                    ยกเลิก
                                  </button>
                                  <button
                                    type="submit"
                                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                                  >
                                    บันทึกการแก้ไข
                                  </button>
                                </div>
                              </form>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Staff / Drivers */}
                  <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <h2 className="font-bold text-slate-900 flex items-center gap-2">
                        <Users className="w-5 h-5 text-blue-600" />
                        บุคลากรในแผนกยานยนต์ ({users.length} คน)
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          setAddUserError("");
                          setShowAddUserModal(true);
                        }}
                        className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        เพิ่มพนักงานใหม่
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {users.map((u) => (
                        <div
                          key={u.id}
                          className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className="w-9 h-9 rounded-full text-white font-bold text-sm flex items-center justify-center shrink-0"
                              style={{ backgroundColor: u.avatar_color }}
                            >
                              {u.name.charAt(0)}
                            </div>
                            <div>
                              <div className="font-semibold text-sm text-slate-900">
                                {u.name}
                              </div>
                              <div className="text-xs text-slate-500 flex items-center gap-2">
                                <span>@{u.username}</span>
                                {u.phone && (
                                  <span className="flex items-center gap-1">
                                    <Phone className="w-3 h-3" /> {u.phone}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                              u.role === "ADMIN"
                                ? "bg-indigo-100 text-indigo-700"
                                : "bg-sky-100 text-sky-700"
                            }`}
                          >
                            {u.role === "ADMIN" ? "หัวหน้าแผนก" : "พนักงานขับรถ"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Add Vehicle Popup Modal */}
      {showAddVehicleModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowAddVehicleModal(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-3 sticky top-0 bg-white z-10">
              <div>
                <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                  <Car className="w-5 h-5 text-blue-600" />
                  เพิ่มรถคันใหม่และตั้งค่าแจ้งเตือน
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  ระบุข้อมูลรถ เลขไมล์ รอบเปลี่ยนน้ำมันเครื่อง วันต่อภาษี และวันหมดอายุประกัน
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddVehicleModal(false)}
                className="p-2 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddVehicle} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ทะเบียนรถ *
                  </label>
                  <input
                    required
                    placeholder="เช่น 2กข 9988 กทม."
                    value={newVehicle.plate_number}
                    onChange={(e) =>
                      setNewVehicle({
                        ...newVehicle,
                        plate_number: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ยี่ห้อ / รุ่น *
                  </label>
                  <input
                    required
                    placeholder="เช่น Toyota Hilux Revo"
                    value={newVehicle.brand_model}
                    onChange={(e) =>
                      setNewVehicle({
                        ...newVehicle,
                        brand_model: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    เลขไมล์ปัจจุบัน (กม.) *
                  </label>
                  <input
                    type="number"
                    required
                    placeholder="เช่น 45000"
                    value={newVehicle.current_odometer}
                    onChange={(e) =>
                      setNewVehicle({
                        ...newVehicle,
                        current_odometer: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ประเภทเชื้อเพลิง
                  </label>
                  <select
                    value={newVehicle.fuel_type}
                    onChange={(e) =>
                      setNewVehicle({
                        ...newVehicle,
                        fuel_type: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  >
                    <option value="ดีเซล">ดีเซล</option>
                    <option value="เบนซิน">เบนซิน</option>
                    <option value="ไฟฟ้า (EV)">ไฟฟ้า (EV)</option>
                    <option value="ไฮบริด">ไฮบริด</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    เปลี่ยนน้ำมันเครื่องทุกกี่ กม. *
                  </label>
                  <input
                    type="number"
                    required
                    placeholder="เช่น 10000"
                    value={newVehicle.oil_change_interval}
                    onChange={(e) =>
                      setNewVehicle({
                        ...newVehicle,
                        oil_change_interval: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ไมล์เปลี่ยนน้ำมันเครื่องล่าสุด
                  </label>
                  <input
                    type="number"
                    placeholder="เว้นว่าง = ใช้ไมล์ปัจจุบัน"
                    value={newVehicle.last_oil_change_odometer}
                    onChange={(e) =>
                      setNewVehicle({
                        ...newVehicle,
                        last_oil_change_odometer: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    วันครบกำหนดต่อภาษี *
                  </label>
                  <input
                    type="date"
                    required
                    value={newVehicle.tax_expiry}
                    onChange={(e) =>
                      setNewVehicle({
                        ...newVehicle,
                        tax_expiry: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    วันหมดอายุประกันภัย *
                  </label>
                  <input
                    type="date"
                    required
                    value={newVehicle.insurance_expiry}
                    onChange={(e) =>
                      setNewVehicle({
                        ...newVehicle,
                        insurance_expiry: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {addVehicleError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                  {addVehicleError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddVehicleModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  เพิ่มรถเข้าสู่แผนก
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add User Popup Modal */}
      {showAddUserModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowAddUserModal(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-3 sticky top-0 bg-white z-10">
              <div>
                <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                  <Users className="w-5 h-5 text-blue-600" />
                  เพิ่มพนักงานใหม่ในแผนก
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  สร้างบัญชีผู้ใช้งานสำหรับพนักงานขับรถหรือหัวหน้าแผนก
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddUserModal(false)}
                className="p-2 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddUser} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ชื่อ-นามสกุล *
                  </label>
                  <input
                    required
                    placeholder="เช่น สมศักดิ์ ขับดี"
                    value={newUser.name}
                    onChange={(e) =>
                      setNewUser({ ...newUser, name: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Username เข้าระบบ *
                  </label>
                  <input
                    required
                    placeholder="เช่น somsak"
                    value={newUser.username}
                    onChange={(e) =>
                      setNewUser({ ...newUser, username: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    รหัสผ่าน *
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="เช่น 1234"
                    value={newUser.password}
                    onChange={(e) =>
                      setNewUser({ ...newUser, password: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    เบอร์โทรศัพท์
                  </label>
                  <input
                    placeholder="เช่น 081-234-5678"
                    value={newUser.phone}
                    onChange={(e) =>
                      setNewUser({ ...newUser, phone: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    สิทธิ์การใช้งาน
                  </label>
                  <select
                    value={newUser.role}
                    onChange={(e) =>
                      setNewUser({ ...newUser, role: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  >
                    <option value="DRIVER">พนักงานขับรถ (User)</option>
                    <option value="ADMIN">หัวหน้าแผนก (Admin)</option>
                  </select>
                </div>
              </div>

              {addUserError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                  {addUserError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddUserModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  เพิ่มผู้ใช้งาน
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Trip Detail & Route Playback Modal */}
      {detailModalTrip && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200">
            <div className="p-5 border-b border-slate-200 flex items-start justify-between gap-4 sticky top-0 bg-white z-10">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-lg text-slate-900">
                    {detailModalTrip.title}
                  </h3>
                  <span
                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                      STATUS_BADGE[detailModalTrip.status]?.className
                    }`}
                  >
                    {STATUS_BADGE[detailModalTrip.status]?.label}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  จุดหมาย: {detailModalTrip.destination_name} • คนขับ:{" "}
                  <strong>{detailModalTrip.driver_name}</strong> • รถ:{" "}
                  <strong>{detailModalTrip.plate_number}</strong>
                </p>
              </div>
              <button
                onClick={() => setDetailModalTrip(null)}
                className="p-2 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Route Map */}
              <FleetMap
                vehicles={vehicles}
                activeTrips={[detailModalTrip]}
                selectedTrip={detailModalTrip}
                height="320px"
              />

              {/* 3-Step Odometer Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    type: "DEPART",
                    label: "1. ก่อนออกเดินทาง",
                    odo: detailModalTrip.start_odometer,
                    color: "border-blue-200 bg-blue-50/50",
                  },
                  {
                    type: "ARRIVE",
                    label: "2. ถึงที่หมาย",
                    odo: detailModalTrip.arrive_odometer,
                    color: "border-amber-200 bg-amber-50/50",
                  },
                  {
                    type: "RETURN",
                    label: "3. กลับถึงที่ทำงาน",
                    odo: detailModalTrip.return_odometer,
                    color: "border-emerald-200 bg-emerald-50/50",
                  },
                ].map((step) => {
                  const cp = (detailModalTrip.checkpoints || []).find(
                    (c) => c.checkpoint_type === step.type
                  );
                  return (
                    <div
                      key={step.type}
                      className={`p-3.5 rounded-xl border ${step.color}`}
                    >
                      <div className="text-xs font-semibold text-slate-600 mb-1">
                        {step.label}
                      </div>
                      <div className="text-xl font-bold text-slate-900 font-mono">
                        {step.odo ? `${step.odo.toLocaleString()} กม.` : "ยังไม่บันทึก"}
                      </div>
                      {cp && (
                        <div className="mt-2 space-y-1 text-xs text-slate-600">
                          <div>เวลา: {cp.recorded_at}</div>
                          {cp.note && <div>หมายเหตุ: {cp.note}</div>}
                          {cp.photo_data && (
                            <img
                              src={cp.photo_data}
                              alt={step.label}
                              className="mt-2 rounded-lg w-full h-28 object-cover border border-slate-200"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {detailModalTrip.total_distance !== null && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="font-semibold text-emerald-900">
                    สรุประยะทางรวมทั้งทริป
                  </div>
                  <div className="text-lg font-bold text-emerald-700">
                    {detailModalTrip.total_distance.toLocaleString()} กิโลเมตร
                    {detailModalTrip.arrive_odometer &&
                      detailModalTrip.start_odometer && (
                        <span className="text-xs font-normal text-emerald-600 ml-2">
                          (ขาไป{" "}
                          {(
                            detailModalTrip.arrive_odometer -
                            detailModalTrip.start_odometer
                          ).toLocaleString()}{" "}
                          กม. / ขากลับ{" "}
                          {(
                            (detailModalTrip.return_odometer || 0) -
                            detailModalTrip.arrive_odometer
                          ).toLocaleString()}{" "}
                          กม.)
                        </span>
                      )}
                  </div>
                </div>
              )}

              {detailModalTrip.notes && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <strong>หมายเหตุงาน:</strong> {detailModalTrip.notes}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
