export type ShiftKind = 'shift' | 'trip';

export interface TruckShift {
  id: string;
  truck_id: string;
  truck_number: number;
  user_id: string;
  user_name: string;
  order_id: string | null;
  order_number: number | null;
  order_name: string | null;
  kind: ShiftKind;
  started_at: string;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  located_ago: number | null; // segundos desde que el GPS tomó la ubicación
  seen_ago: number | null;    // segundos desde la última señal del teléfono
}

export interface MyTracking {
  trucks: { id: string; number: number }[];
  shift: TruckShift | null;
}

export interface StartShiftInput {
  truckId: string;
  kind: ShiftKind;
  orderId?: string;
  consent: true;
}

export interface PositionInput { lat: number; lng: number; accuracy: number; ageSec: number }

// Camión dibujado en RouteMap
export interface MapTruck {
  id: string;
  number: number;
  lat: number;
  lng: number;
  label: string;
  online: boolean;
}
