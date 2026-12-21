import type { InvoiceKind, InvoiceStatus } from '../types/invoice';

type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export const invoiceCode = (n: number) => `FAC-${String(n).padStart(4, '0')}`;

export const kindLabels: Record<InvoiceKind, string> = {
  customer: 'Cliente',
  materials: 'Materiales y horas',
};

export const invoiceStatusInfo: Record<InvoiceStatus, { label: string; tone: Tone }> = {
  pending: { label: 'Pendiente', tone: 'warning' },
  overdue: { label: 'Vencida', tone: 'danger' },
  paid: { label: 'Pagada', tone: 'success' },
  assigned: { label: 'Asignada', tone: 'info' },
};

// Estados que aplican según el tipo de factura (para el filtro)
export const statusesByKind: Record<InvoiceKind | '', InvoiceStatus[]> = {
  '': ['pending', 'overdue', 'paid', 'assigned'],
  customer: ['pending', 'overdue', 'paid'],
  materials: ['pending', 'assigned'],
};

// Días que faltan (o pasaron) para el vencimiento
export function daysToDue(dueDate: string | null): number | null {
  if (!dueDate) return null;
  const due = new Date(`${dueDate}T00:00:00`).getTime();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  return Math.round((due - now.getTime()) / 86_400_000);
}
