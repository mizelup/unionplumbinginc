export type MachineStatus = 'available' | 'maintenance';
export type MachineEffectiveStatus = 'available' | 'in_use' | 'maintenance';

export interface Machine {
  id: string;
  code: string;
  name: string;
  serial: string | null;
  notes: string | null;
  status: MachineStatus;
  effective_status: MachineEffectiveStatus;
  current_order_id: string | null;
  current_order_number: number | null;
}

export interface MachinePage { items: Machine[]; total: number; page: number; pageSize: number }

export interface MachineInput {
  code: string;
  name: string;
  serial?: string;
  notes?: string;
  status: MachineStatus;
}

export interface MachineFilters { q?: string; status?: MachineEffectiveStatus; page: number; pageSize: number }

export const machineStatusLabels: Record<MachineEffectiveStatus, { label: string; tone: 'success' | 'info' | 'warning' }> = {
  available: { label: 'Disponible', tone: 'success' },
  in_use: { label: 'En uso', tone: 'info' },
  maintenance: { label: 'Mantenimiento', tone: 'warning' },
};

export interface MachineOverlap {
  machine_id: string;
  code: string;
  name: string;
  orders: { id: string; number: number; name: string; group_name: string | null; same_group: boolean }[];
}

export interface OrderMachine {
  machine_id: string;
  code: string;
  name: string;
  serial: string | null;
  status: MachineStatus;
}

export interface ExternalItem {
  id?: string;
  kind: 'material' | 'machine';
  name: string;
  quantity: number;
  origin: string;
}
