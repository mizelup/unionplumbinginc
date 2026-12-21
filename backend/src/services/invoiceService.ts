import { AppError } from '../utils/AppError';
import { InvoiceModel } from '../models/Invoice';
import type { Role } from '../models/User';
import type { InvoiceQuery } from '../validators/invoiceValidators';

interface Actor { id: string; role: Role }

// El encargado de camión solo ve las facturas de sus grupos (lo decide el servidor)
const scopeOf = (a: Actor) => (a.role === 'truck_owner' ? a.id : undefined);

// Aritmética de fechas "YYYY-MM-DD" en UTC (sin saltos por zona horaria)
const parse = (iso: string) => new Date(`${iso}T00:00:00Z`);
const fmt = (d: Date) => d.toISOString().slice(0, 10);
function shift(iso: string, unit: 'day' | 'month' | 'year', n: number) {
  const d = parse(iso);
  if (unit === 'day') d.setUTCDate(d.getUTCDate() + n);
  else if (unit === 'month') d.setUTCMonth(d.getUTCMonth() + n);
  else d.setUTCFullYear(d.getUTCFullYear() + n);
  return fmt(d);
}

// Ventana de cada periodo: 14 días, 12 meses o 5 años (la anterior es la misma ventana corrida atrás)
const WINDOW = { day: 14, month: 12, year: 5 } as const;

export const invoiceService = {
  async list(filters: InvoiceQuery, actor: Actor) {
    const scope = scopeOf(actor);
    const [{ rows, total }, stats] = await Promise.all([
      InvoiceModel.findPage(filters, scope),
      InvoiceModel.stats(scope),
    ]);
    return { items: rows, total, page: filters.page, pageSize: filters.pageSize, stats };
  },

  async get(id: string, actor: Actor) {
    const row = await InvoiceModel.findById(id, scopeOf(actor));
    if (!row) throw new AppError('Factura no encontrada', 404);
    const items = await InvoiceModel.items(id);
    return {
      ...row,
      items,
      profit: items.reduce((s, it) => s + it.quantity * (it.unit_price - it.unit_cost), 0),
    };
  },

  async summary() {
    const [stats, products] = await Promise.all([InvoiceModel.stats(), InvoiceModel.productProfit()]);
    return { stats, products };
  },

  async sales(period: 'day' | 'month' | 'year') {
    const today = await InvoiceModel.today();
    // Fin de la ventana actual: hoy / primer día del mes / primer día del año
    const end = period === 'day' ? today : period === 'month' ? `${today.slice(0, 7)}-01` : `${today.slice(0, 4)}-01-01`;
    const n = WINDOW[period];
    const start = shift(end, period, -(n - 1));
    const [current, previous] = await Promise.all([
      InvoiceModel.sales(period, start, end),
      InvoiceModel.sales(period, shift(start, period, -n), shift(end, period, -n)),
    ]);
    const sum = (a: { total: number }[]) => a.reduce((s, x) => s + x.total, 0);
    return { period, current, previous, total: sum(current), previous_total: sum(previous) };
  },

  async pay(id: string, actor: Actor) {
    const row = await InvoiceModel.findById(id);
    if (!row) throw new AppError('Factura no encontrada', 404);
    if (row.kind !== 'customer') throw new AppError('Solo las facturas de cliente se marcan como pagadas', 400);
    if (row.amount === null) throw new AppError('Define primero el precio de la orden', 409);
    if (!(await InvoiceModel.markPaid(id, actor.id))) throw new AppError('La factura ya no está pendiente', 409);
    return invoiceService.get(id, actor);
  },

  async unpay(id: string, actor: Actor) {
    if (!(await InvoiceModel.markUnpaid(id))) throw new AppError('La factura no está pagada', 409);
    return invoiceService.get(id, actor);
  },

  async assign(id: string, groupId: string, actor: Actor) {
    if (!(await InvoiceModel.groupExists(groupId))) throw new AppError('Grupo no encontrado', 404);
    if (!(await InvoiceModel.assign(id, groupId, actor.id))) {
      throw new AppError('Solo las facturas de materiales se asignan a un grupo', 409);
    }
    return invoiceService.get(id, actor);
  },

  async unassign(id: string, actor: Actor) {
    if (!(await InvoiceModel.unassign(id))) throw new AppError('La factura no está asignada', 409);
    return invoiceService.get(id, actor);
  },

  async setAmount(id: string, amount: number, actor: Actor) {
    if (!(await InvoiceModel.setAmount(id, amount))) {
      throw new AppError('Solo se puede definir el precio de una factura de cliente pendiente', 409);
    }
    return invoiceService.get(id, actor);
  },
};
