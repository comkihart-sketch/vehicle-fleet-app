"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import { OFFICE_HQ, type Trip, type Vehicle } from "@/lib/types";

interface FleetMapProps {
  vehicles: Vehicle[];
  activeTrips: Trip[];
  selectedTrip?: Trip | null;
  height?: string;
  onSelectTrip?: (trip: Trip) => void;
}

export default function FleetMap({
  vehicles,
  activeTrips,
  selectedTrip,
  height = "460px",
  onSelectTrip,
}: FleetMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [OFFICE_HQ.lat, OFFICE_HQ.lng],
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;
    layerGroupRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();
    const boundsPoints: L.LatLngExpression[] = [[OFFICE_HQ.lat, OFFICE_HQ.lng]];

    // HQ Marker
    const hqIcon = L.divIcon({
      className: "custom-hq-icon",
      html: `<div style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:10px;background:#0f172a;color:#fff;font-weight:700;font-size:12px;border:2px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,0.3);">HQ</div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });
    L.marker([OFFICE_HQ.lat, OFFICE_HQ.lng], { icon: hqIcon })
      .bindPopup(
        `<div style="font-size:13px;"><strong>${OFFICE_HQ.name}</strong><br/><span style="color:#64748b;">จุดจอดรถส่วนกลาง</span></div>`
      )
      .addTo(layerGroup);

    // If a specific trip is selected (route playback or focused live trip)
    if (selectedTrip) {
      const logs = selectedTrip.location_logs || [];
      const coords: L.LatLngExpression[] = logs.map((l) => [l.lat, l.lng]);

      if (coords.length >= 2) {
        L.polyline(coords, {
          color: selectedTrip.status === "COMPLETED" ? "#10b981" : "#2563eb",
          weight: 5,
          opacity: 0.85,
          dashArray: selectedTrip.status === "DEPARTED" ? "8, 6" : undefined,
        }).addTo(layerGroup);

        coords.forEach((c) => boundsPoints.push(c));
      }

      // Destination pin
      if (selectedTrip.destination_lat && selectedTrip.destination_lng) {
        const destIcon = L.divIcon({
          className: "custom-dest-icon",
          html: `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:#ef4444;color:#fff;font-weight:700;font-size:13px;border:2px solid #fff;box-shadow:0 4px 10px rgba(239,68,68,0.4);">★</div>`,
          iconSize: [30, 30],
          iconAnchor: [15, 15],
        });
        L.marker([selectedTrip.destination_lat, selectedTrip.destination_lng], {
          icon: destIcon,
        })
          .bindPopup(
            `<div style="font-size:13px;"><strong>จุดหมาย:</strong> ${selectedTrip.destination_name}<br/><span style="color:#64748b;">งาน: ${selectedTrip.title}</span></div>`
          )
          .addTo(layerGroup);
        boundsPoints.push([
          selectedTrip.destination_lat,
          selectedTrip.destination_lng,
        ]);
      }

      // Checkpoint markers
      const cpColors: Record<string, { bg: string; label: string }> = {
        DEPART: { bg: "#2563eb", label: "1. ออกเดินทาง" },
        ARRIVE: { bg: "#f59e0b", label: "2. ถึงที่หมาย" },
        RETURN: { bg: "#10b981", label: "3. กลับถึงที่ทำงาน" },
      };

      (selectedTrip.checkpoints || []).forEach((cp) => {
        if (cp.lat && cp.lng) {
          const info = cpColors[cp.checkpoint_type] || {
            bg: "#475569",
            label: cp.checkpoint_type,
          };
          const cpIcon = L.divIcon({
            className: "custom-cp-icon",
            html: `<div style="padding:2px 7px;border-radius:9999px;background:${info.bg};color:#fff;font-size:11px;font-weight:600;white-space:nowrap;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.25);">${info.label}</div>`,
            iconSize: [100, 24],
            iconAnchor: [50, 12],
          });
          L.marker([cp.lat, cp.lng], { icon: cpIcon })
            .bindPopup(
              `<div style="font-size:13px;">
                <strong>${info.label}</strong><br/>
                เลขไมล์: <strong>${cp.odometer_reading.toLocaleString()} กม.</strong><br/>
                เวลา: ${cp.recorded_at}<br/>
                ${cp.note ? `หมายเหตุ: ${cp.note}` : ""}
              </div>`
            )
            .addTo(layerGroup);
          boundsPoints.push([cp.lat, cp.lng]);
        }
      });

      // Live vehicle position if active
      if (
        (selectedTrip.status === "DEPARTED" || selectedTrip.status === "ARRIVED") &&
        selectedTrip.vehicle_lat &&
        selectedTrip.vehicle_lng
      ) {
        const carIcon = L.divIcon({
          className: "custom-car-live",
          html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;">
            <span class="fleet-pulse" style="position:absolute;width:38px;height:38px;border-radius:9999px;background:#2563eb;"></span>
            <div style="position:relative;padding:4px 10px;border-radius:9999px;background:#1d4ed8;color:#fff;font-size:12px;font-weight:700;white-space:nowrap;border:2px solid #fff;box-shadow:0 4px 12px rgba(29,78,216,0.45);">🚗 ${selectedTrip.plate_number}</div>
          </div>`,
          iconSize: [120, 32],
          iconAnchor: [60, 16],
        });
        L.marker([selectedTrip.vehicle_lat, selectedTrip.vehicle_lng], {
          icon: carIcon,
        })
          .bindPopup(
            `<div style="font-size:13px;">
              <strong>${selectedTrip.plate_number}</strong> (${selectedTrip.brand_model})<br/>
              คนขับ: ${selectedTrip.driver_name}<br/>
              อัปเดตล่าสุด: ${selectedTrip.vehicle_last_updated || "-"}
            </div>`
          )
          .addTo(layerGroup);
        boundsPoints.push([selectedTrip.vehicle_lat, selectedTrip.vehicle_lng]);
      }
    } else {
      // Overview mode: show all active trips routes + all vehicles
      const activeByVehicle = new Map<number, Trip>();
      activeTrips.forEach((t) => {
        if (t.status === "DEPARTED" || t.status === "ARRIVED") {
          activeByVehicle.set(t.vehicle_id, t);
          if (t.location_logs && t.location_logs.length >= 2) {
            const pts: L.LatLngExpression[] = t.location_logs.map((l) => [
              l.lat,
              l.lng,
            ]);
            L.polyline(pts, {
              color: t.status === "DEPARTED" ? "#2563eb" : "#f59e0b",
              weight: 4,
              opacity: 0.7,
              dashArray: t.status === "DEPARTED" ? "6, 6" : undefined,
            }).addTo(layerGroup);
          }
          if (t.destination_lat && t.destination_lng) {
            const destDot = L.divIcon({
              className: "custom-dest-dot",
              html: `<div style="width:14px;height:14px;border-radius:9999px;background:#ef4444;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>`,
              iconSize: [14, 14],
              iconAnchor: [7, 7],
            });
            L.marker([t.destination_lat, t.destination_lng], { icon: destDot })
              .bindPopup(
                `<div style="font-size:12px;"><strong>จุดหมาย:</strong> ${t.destination_name}<br/>คนขับ: ${t.driver_name}</div>`
              )
              .addTo(layerGroup);
            boundsPoints.push([t.destination_lat, t.destination_lng]);
          }
        }
      });

      vehicles.forEach((v) => {
        if (!v.last_lat || !v.last_lng) return;
        const activeTrip = activeByVehicle.get(v.id);
        if (!activeTrip && v.status !== "IN_USE") return; // keep HQ uncluttered, focus on active cars on map

        const isDeparted = activeTrip?.status === "DEPARTED";
        const bg = isDeparted ? "#2563eb" : "#d97706";
        const statusText = isDeparted ? "กำลังเดินทาง" : "ถึงที่หมายแล้ว";

        const icon = L.divIcon({
          className: "custom-vehicle-marker",
          html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;">
            ${isDeparted ? `<span class="fleet-pulse" style="position:absolute;width:36px;height:36px;border-radius:9999px;background:${bg};"></span>` : ""}
            <div style="position:relative;padding:4px 9px;border-radius:9999px;background:${bg};color:#fff;font-size:11px;font-weight:700;white-space:nowrap;border:2px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.28);">
              🚗 ${v.plate_number}
            </div>
          </div>`,
          iconSize: [120, 30],
          iconAnchor: [60, 15],
        });

        const marker = L.marker([v.last_lat, v.last_lng], { icon })
          .bindPopup(
            `<div style="font-size:13px;min-width:190px;">
              <strong>${v.plate_number}</strong> <span style="color:${bg};font-weight:600;">(${statusText})</span><br/>
              รถ: ${v.brand_model}<br/>
              ${activeTrip ? `คนขับ: <strong>${activeTrip.driver_name}</strong><br/>จุดหมาย: ${activeTrip.destination_name}<br/>` : ""}
              เลขไมล์ล่าสุด: ${v.current_odometer.toLocaleString()} กม.<br/>
              <span style="color:#64748b;font-size:11px;">อัปเดต: ${v.last_updated_at || "-"}</span>
            </div>`
          )
          .addTo(layerGroup);

        if (activeTrip && onSelectTrip) {
          marker.on("click", () => onSelectTrip(activeTrip));
        }

        boundsPoints.push([v.last_lat, v.last_lng]);
      });
    }

    if (boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), {
        padding: [45, 45],
        maxZoom: 14,
      });
    } else {
      map.setView([OFFICE_HQ.lat, OFFICE_HQ.lng], 12);
    }
  }, [vehicles, activeTrips, selectedTrip, onSelectTrip]);

  return (
    <div
      ref={containerRef}
      style={{ height, width: "100%" }}
      className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50"
    />
  );
}
