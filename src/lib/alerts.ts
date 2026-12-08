import type { Vehicle } from "./types";

export interface VehicleAlert {
  id: string;
  vehicleId: number;
  plateNumber: string;
  brandModel: string;
  category: "OIL" | "TAX" | "INSURANCE";
  severity: "CRITICAL" | "WARNING";
  title: string;
  detail: string;
}

function diffDaysFromToday(dateStr: string): number | null {
  if (!dateStr) return null;
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const target = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function getVehicleAlerts(vehicles: Vehicle[]): VehicleAlert[] {
  const alerts: VehicleAlert[] = [];

  for (const v of vehicles) {
    // 1. Oil Change Check
    const interval = v.oil_change_interval || 10000;
    const lastOil = v.last_oil_change_odometer ?? 0;
    const nextOilOdo = lastOil + interval;
    const kmLeft = nextOilOdo - v.current_odometer;

    if (kmLeft <= 0) {
      alerts.push({
        id: `oil-${v.id}`,
        vehicleId: v.id,
        plateNumber: v.plate_number,
        brandModel: v.brand_model,
        category: "OIL",
        severity: "CRITICAL",
        title: "เลยกำหนดเปลี่ยนน้ำมันเครื่อง",
        detail: `เกินรอบมาแล้ว ${Math.abs(kmLeft).toLocaleString()} กม. (ครบกำหนดที่ ${nextOilOdo.toLocaleString()} กม.)`,
      });
    } else if (kmLeft <= 1000) {
      alerts.push({
        id: `oil-${v.id}`,
        vehicleId: v.id,
        plateNumber: v.plate_number,
        brandModel: v.brand_model,
        category: "OIL",
        severity: "WARNING",
        title: "ใกล้ถึงรอบเปลี่ยนน้ำมันเครื่อง",
        detail: `เหลืออีก ${kmLeft.toLocaleString()} กม. (ครบกำหนดที่ ${nextOilOdo.toLocaleString()} กม.)`,
      });
    }

    // 2. Tax Expiry Check (warn within 30 days)
    const taxDays = diffDaysFromToday(v.tax_expiry);
    if (taxDays !== null) {
      if (taxDays < 0) {
        alerts.push({
          id: `tax-${v.id}`,
          vehicleId: v.id,
          plateNumber: v.plate_number,
          brandModel: v.brand_model,
          category: "TAX",
          severity: "CRITICAL",
          title: "ภาษีรถยนต์ขาดอายุแล้ว",
          detail: `เลยกำหนดมา ${Math.abs(taxDays)} วัน (ครบกำหนด ${v.tax_expiry})`,
        });
      } else if (taxDays <= 30) {
        alerts.push({
          id: `tax-${v.id}`,
          vehicleId: v.id,
          plateNumber: v.plate_number,
          brandModel: v.brand_model,
          category: "TAX",
          severity: "WARNING",
          title: "ใกล้ถึงกำหนดต่อภาษี",
          detail:
            taxDays === 0
              ? `ครบกำหนดวันนี้ (${v.tax_expiry})`
              : `เหลืออีก ${taxDays} วัน (ครบกำหนด ${v.tax_expiry})`,
        });
      }
    }

    // 3. Insurance Expiry Check (warn within 30 days)
    const insDays = diffDaysFromToday(v.insurance_expiry);
    if (insDays !== null) {
      if (insDays < 0) {
        alerts.push({
          id: `ins-${v.id}`,
          vehicleId: v.id,
          plateNumber: v.plate_number,
          brandModel: v.brand_model,
          category: "INSURANCE",
          severity: "CRITICAL",
          title: "ประกันภัยหมดอายุแล้ว",
          detail: `หมดอายุมา ${Math.abs(insDays)} วัน (หมดอายุ ${v.insurance_expiry})`,
        });
      } else if (insDays <= 30) {
        alerts.push({
          id: `ins-${v.id}`,
          vehicleId: v.id,
          plateNumber: v.plate_number,
          brandModel: v.brand_model,
          category: "INSURANCE",
          severity: "WARNING",
          title: "ประกันภัยใกล้หมดอายุ",
          detail:
            insDays === 0
              ? `หมดอายุวันนี้ (${v.insurance_expiry})`
              : `เหลืออีก ${insDays} วัน (หมดอายุ ${v.insurance_expiry})`,
        });
      }
    }
  }

  // Sort CRITICAL first, then WARNING
  return alerts.sort((a, b) => {
    if (a.severity === b.severity) return a.vehicleId - b.vehicleId;
    return a.severity === "CRITICAL" ? -1 : 1;
  });
}
