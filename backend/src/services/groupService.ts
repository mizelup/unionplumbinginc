import { AppError } from '../utils/AppError';
import { WorkGroupModel } from '../models/WorkGroup';
import { EmployeeModel } from '../models/Employee';

interface GroupInput { name: string; leaderId: string; memberIds: string[] }

async function prepare(input: GroupInput, excludeId?: string) {
  if (await WorkGroupModel.nameTaken(input.name, excludeId)) {
    throw new AppError('Ya existe un grupo con ese nombre', 409);
  }
  // el encargado siempre es integrante
  const memberIds = [...new Set([...input.memberIds, input.leaderId])];
  if ((await EmployeeModel.countActive(memberIds)) !== memberIds.length) {
    throw new AppError('Algún empleado no existe o está inactivo', 400);
  }
  return { name: input.name, leaderId: input.leaderId, memberIds };
}

export const groupService = {
  list: () => WorkGroupModel.findAll(),

  async get(id: string) {
    const group = await WorkGroupModel.findById(id);
    if (!group) throw new AppError('Grupo no encontrado', 404);
    return group;
  },

  async create(input: GroupInput) {
    const id = await WorkGroupModel.create(await prepare(input));
    return groupService.get(id);
  },

  async update(id: string, input: GroupInput) {
    await groupService.get(id);
    await WorkGroupModel.update(id, await prepare(input, id));
    return groupService.get(id);
  },

  async archive(id: string) {
    if (!(await WorkGroupModel.archive(id))) throw new AppError('Grupo no encontrado', 404);
  },

  async addMember(id: string, userId: string) {
    await groupService.get(id);
    if ((await EmployeeModel.countActive([userId])) !== 1) {
      throw new AppError('El empleado no existe o está inactivo', 400);
    }
    await WorkGroupModel.addMember(id, userId);
    return groupService.get(id);
  },
};