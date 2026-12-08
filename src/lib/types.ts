export type UserRole = "ADMIN" | "DRIVER";
export type VehicleStatus = "AVAILABLE" | "IN_USE" | "MAINTENANCE";
export type TripStatus =
  | "PLANNED"
  | "DEPARTED"
  | "ARRIVED"
  | "COMPLETED"
  | "CANCELLED";
export type CheckpointType = "DEPART" | "ARRIVE" | "RETURN";

export interface User {
  id: number;
  username: string;
  name: string;
  phone: string;
  role: UserRole;
  avatar_color: string;
  is_active: number;
  created_at: string;
}

export interface Vehicle {
  id: number;
  plate_number: string;
  brand_model: string;
  fuel_type: string;
  current_odometer: number;
  oil_change_interval: number;
  last_oil_change_odometer: number;
  status: VehicleStatus;
  tax_expiry: string;
  insurance_expiry: string;
  last_lat: number | null;
  last_lng: number | null;
  last_updated_at: string | null;
}

export interface TripCheckpoint {
  id: number;
  trip_id: number;
  checkpoint_type: CheckpointType;
  odometer_reading: number;
  photo_data: string | null;
  lat: number | null;
  lng: number | null;
  note: string | null;
  recorded_at: string;
}

export interface LocationLog {
  id: number;
  trip_id: number;
  vehicle_id: number;
  driver_id: number;
  lat: number;
  lng: number;
  speed: number | null;
  recorded_at: string;
}

export interface Trip {
  id: number;
  vehicle_id: number;
  driver_id: number;
  created_by: number;
  title: string;
  destination_name: string;
  destination_lat: number | null;
  destination_lng: number | null;
  requester_name: string;
  scheduled_at: string;
  status: TripStatus;
  start_odometer: number | null;
  arrive_odometer: number | null;
  return_odometer: number | null;
  total_distance: number | null;
  notes: string | null;
  location_requested_at?: string | null;
  created_at: string;
  updated_at: string;
  // Joined fields
  plate_number?: string;
  brand_model?: string;
  vehicle_odometer?: number;
  driver_name?: string;
  driver_phone?: string;
  driver_avatar_color?: string;
  vehicle_lat?: number | null;
  vehicle_lng?: number | null;
  vehicle_last_updated?: string | null;
  checkpoints?: TripCheckpoint[];
  location_logs?: LocationLog[];
}

export const OFFICE_HQ = {
  name: "โรงพยาบาลเกษมราษฎร์ อินเตอร์เนชั่นแนล อรัญประเทศ",
  lat: 13.7116898,
  lng: 102.4774905,
};
