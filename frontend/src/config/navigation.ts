import {
  CalendarDays, CircleUser, ClipboardList, FileText, LayoutDashboard, MapPinned, Package, Receipt,
  ShoppingCart, Tags, UserCog, Users, Warehouse, type LucideIcon,
} from 'lucide-react';
import type { Role } from '../types/auth';

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  roles: Role[];
  section: 'general' | 'tools';
}

const ALL: Role[] = ['admin', 'warehouse', 'truck_owner'];

export const navItems: NavItem[] = [
  { label: 'Dashboard', path: '/', icon: LayoutDashboard, roles: ALL, section: 'general' },
  { label: 'Calendario', path: '/calendario', icon: CalendarDays, roles: ALL, section: 'general' },
  { label: 'Work Orders', path: '/work-orders', icon: ClipboardList, roles: ALL, section: 'general' },
  { label: 'Inventario', path: '/inventario', icon: Package, roles: ALL, section: 'general' },
  { label: 'Categorías', path: '/categorias', icon: Tags, roles: ALL, section: 'general' },
  { label: 'Customers', path: '/customers', icon: Users, roles: ALL, section: 'general' },
  { label: 'Bodega y camiones', path: '/bodega', icon: Warehouse, roles: ALL, section: 'general' },
  { label: 'Rastreo de camiones', path: '/rastreo', icon: MapPinned, roles: ALL, section: 'general' },
  { label: 'Solicitudes de materiales', path: '/solicitudes', icon: ShoppingCart, roles: ['admin', 'warehouse'], section: 'general' },
  { label: 'Facturas', path: '/facturas', icon: Receipt, roles: ['admin'], section: 'general' },
  { label: 'Mis facturas', path: '/mis-facturas', icon: FileText, roles: ['truck_owner'], section: 'general' },
  { label: 'Empleados', path: '/empleados', icon: UserCog, roles: ['admin'], section: 'general' },
  { label: 'Perfil', path: '/perfil', icon: CircleUser, roles: ALL, section: 'tools' },
];


