import { createContext } from 'react';
import type { StartShiftInput, TruckShift } from '../types/tracking';

export interface TrackingContextValue {
  trucks: { id: string; number: number }[]; // camiones asignados al encargado
  shift: TruckShift | null;                 // su turno o viaje activo
  sharing: boolean;                         // true si ESTE dispositivo está enviando la ubicación
  lastSentAt: number | null;
  problem: string;                          // GPS apagado, sin conexión, turno cerrado...
  start: (input: Omit<StartShiftInput, 'consent'>) => Promise<TruckShift>; // llamar solo si la persona aceptó
  stop: (id?: string) => Promise<void>;     // con id: solo si ese es el turno activo
}

export const TrackingContext = createContext<TrackingContextValue | null>(null);
