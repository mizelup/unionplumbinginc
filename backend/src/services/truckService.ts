import { AppError } from '../utils/AppError';
import { TruckModel } from '../models/Truck';
import { TruckStockModel, type StockLine } from '../models/TruckStock';
import type { Role } from '../models/User';
import { storageService } from './storageService';

interface Actor { id: string; role: Role }
interface MovementInput { items: StockLine[]; note?: string }

// Regla de edición: admin o encargado asignado a ESE camión.
// Para permitir que bodega también cargue camiones, cambia solo esta función.
async function canEdit(actor: Actor, truckId: string) {
  if (actor.role === 'admin') return true;
  if (actor.role === 'truck_owner') return TruckModel.isAssigned(actor.id, truckId);
  return false;
}

async function getRow(id: string) {
  const truck = await TruckModel.findById(id);
  if (!truck) throw new AppError('Camión no encontrado', 404);
  return truck;
}

async function assertEditable(actor: Actor, truckId: string) {
  const truck = await getRow(truckId);
  if (!truck.is_active) throw new AppError('El camión está inactivo', 400);
  if (!(await canEdit(actor, truckId))) {
    throw new AppError('Solo el administrador o el encargado de este camión puede modificarlo', 403);
  }
}

// Une productos repetidos sumando cantidades
function merge(items: StockLine[]): StockLine[] {
  const totals = new Map<string, number>();
  for (const i of items) totals.set(i.productId, (totals.get(i.productId) ?? 0) + i.quantity);
  return [...totals].map(([productId, quantity]) => ({ productId, quantity }));
}

export const truckService = {
  async list(actor: Actor) {
    const [trucks, warehouse, assigned] = await Promise.all([
      TruckModel.findAll(),
      TruckModel.warehouseSummary(),
      actor.role === 'truck_owner' ? TruckModel.assignedIds(actor.id) : Promise.resolve([] as string[]),
    ]);
    const mine = new Set(assigned);
    return {
      trucks: trucks.map((t) => ({ ...t, can_edit: actor.role === 'admin' || mine.has(t.id) })),
      warehouse,
    };
  },

  async get(id: string, actor: Actor) {
    const truck = await getRow(id);
    return { ...truck, can_edit: await canEdit(actor, id) };
  },

  async items(id: string, q?: string) {
    await getRow(id);
    const rows = await TruckStockModel.findItems(id, q);
    const urls = await storageService.signedUrls(rows.map((r) => r.image_path).filter((p): p is string => !!p));
    return rows.map(({ image_path, ...r }) => ({
      ...r,
      image_url: image_path ? (urls.get(image_path) ?? null) : null,
    }));
  },

  async movements(id: string) {
    await getRow(id);
    return TruckStockModel.movements(id);
  },

  async load(id: string, input: MovementInput, actor: Actor) {
    await assertEditable(actor, id);
    await TruckStockModel.load(id, merge(input.items), input.note?.trim() || null, actor.id);
    return truckService.get(id, actor);
  },

  async deliver(id: string, input: MovementInput, actor: Actor) {
    await assertEditable(actor, id);
    await TruckStockModel.deliver(id, merge(input.items), input.note?.trim() || null, actor.id);
    return truckService.get(id, actor);
  },
};