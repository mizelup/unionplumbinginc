import type { Role } from '../types/auth';

export const roleLabels: Record<Role, string> = {
  admin: 'Administrador',
  warehouse: 'Bodega',
  truck_owner: 'Encargado de camión',
};