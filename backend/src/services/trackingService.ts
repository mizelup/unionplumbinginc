import { AppError } from '../utils/AppError';
import { TruckModel } from '../models/Truck';
import { TruckShiftModel } from '../models/TruckShift';
import { WorkOrderModel } from '../models/WorkOrder';
import type { Role } from '../models/User';
import type { PositionInput, StartShiftInput } from '../validators/trackingValidators';

interface Actor { id: string; role: Role }

export const trackingService = {
  // Administrador y bodega ven todos los camiones; el encargado solo se ve a sí mismo
  async live(actor: Actor) {
    await TruckShiftModel.closeExpired();
    return TruckShiftModel.findActive(actor.role === 'truck_owner' ? actor.id : undefined);
  },

  async mine(actor: Actor) {
    await TruckShiftModel.closeExpired();
    const [trucks, active] = await Promise.all([
      TruckShiftModel.trucksOf(actor.id),
      TruckShiftModel.findActive(actor.id),
    ]);
    return { trucks, shift: active[0] ?? null };
  },

  async start(input: StartShiftInput, actor: Actor) {
    const truck = await TruckModel.findById(input.truckId);
    if (!truck) throw new AppError('Camión no encontrado', 404);
    if (!truck.is_active) throw new AppError('El camión está inactivo', 400);
    if (!(await TruckModel.isAssigned(actor.id, input.truckId))) {
      throw new AppError('Solo el encargado de este camión puede compartir su ubicación', 403);
    }
    const orderId = input.kind === 'trip' ? input.orderId! : null;
    if (orderId && !(await WorkOrderModel.findById(orderId, actor.id))) throw new AppError('Orden no encontrada', 404);

    await TruckShiftModel.closeExpired();
    try {
      const id = await TruckShiftModel.start({ truckId: input.truckId, userId: actor.id, kind: input.kind, orderId });
      return await TruckShiftModel.findActiveById(id);
    } catch (e) {
      // El índice único impide dos turnos activos en el mismo camión
      if ((e as { code?: string }).code === '23505') {
        throw new AppError('Otra persona ya tiene un turno activo en este camión', 409);
      }
      throw e;
    }
  },

  async position(id: string, input: PositionInput, actor: Actor) {
    if (!(await TruckShiftModel.savePosition(id, actor.id, input))) throw new AppError('El turno ya terminó', 409);
  },

  // Lo termina su dueño, o el administrador si quedó abierto. Terminar dos veces no es un error
  async stop(id: string, actor: Actor) {
    const shift = await TruckShiftModel.findActiveById(id);
    if (!shift) return;
    if (shift.user_id !== actor.id && actor.role !== 'admin') throw new AppError('No puedes terminar este turno', 403);
    await TruckShiftModel.end(id);
  },
};
