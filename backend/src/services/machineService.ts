import { AppError } from '../utils/AppError';
import { MachineModel } from '../models/Machine';
import type { MachineInput, MachineQuery } from '../validators/machineValidators';

const clean = (v?: string) => v?.trim() || null;
const data = (i: MachineInput) => ({ code: i.code, name: i.name, serial: clean(i.serial), notes: clean(i.notes), status: i.status });

export const machineService = {
  async list(f: MachineQuery) {
    const { rows, total } = await MachineModel.findPage(f);
    return { items: rows, total, page: f.page, pageSize: f.pageSize };
  },

  async create(i: MachineInput) {
    if (await MachineModel.codeTaken(i.code)) throw new AppError('Ya existe una máquina con ese código', 409);
    const id = await MachineModel.create(data(i));
    return MachineModel.findById(id);
  },

  async update(id: string, i: MachineInput) {
    if (!(await MachineModel.findById(id))) throw new AppError('Máquina no encontrada', 404);
    if (await MachineModel.codeTaken(i.code, id)) throw new AppError('Ya existe una máquina con ese código', 409);
    await MachineModel.update(id, data(i));
    return MachineModel.findById(id);
  },

  async archive(id: string) {
    if (!(await MachineModel.findById(id))) throw new AppError('Máquina no encontrada', 404);
    const open = await MachineModel.inOpenOrders(id);
    if (open.length) {
      throw new AppError(`No se puede archivar: está en órdenes sin finalizar (${open.map((n) => `WO-${String(n).padStart(4, '0')}`).join(', ')})`, 409);
    }
    await MachineModel.archive(id);
  },
};
