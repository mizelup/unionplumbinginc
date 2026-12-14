import { AppError } from '../utils/AppError';
import { generateOpaqueToken } from '../utils/tokens';
import { hashPassword } from '../utils/passwords';
import { EmployeeModel, type EmployeeInput } from '../models/Employee';
import { UserModel } from '../models/User';
import { RefreshTokenModel } from '../models/RefreshToken';
import { authService } from './authService';

const dedupe = <T>(items: T[]) => [...new Set(items)];

const normalize = (input: EmployeeInput): EmployeeInput => ({
  ...input,
  specialties: dedupe(input.specialties),
  truckIds: dedupe(input.truckIds),
});

export const employeeService = {
  list: () => EmployeeModel.findAll(),

  async get(id: string) {
    const employee = await EmployeeModel.findById(id);
    if (!employee) throw new AppError('Empleado no encontrado', 404);
    return employee;
  },

  async create(input: EmployeeInput) {
    if (await UserModel.findByEmail(input.email)) throw new AppError('El correo ya está registrado', 409);
    // contraseña aleatoria inutilizable: el empleado define la suya desde el correo
    const passwordHash = await hashPassword(generateOpaqueToken());
    const id = await EmployeeModel.create({ ...normalize(input), passwordHash });
    await authService.sendInvite({ id, name: input.name, email: input.email });
    return employeeService.get(id);
  },

  async update(id: string, input: EmployeeInput, actorId: string) {
    const current = await employeeService.get(id);
    const other = await UserModel.findByEmail(input.email);
    if (other && other.id !== id) throw new AppError('El correo ya está registrado', 409);
    if (id === actorId && input.role !== current.role) {
      throw new AppError('No puedes cambiar tu propio rol', 400);
    }
    await EmployeeModel.update(id, normalize(input));
    if (input.role !== current.role) await RefreshTokenModel.revokeAllForUser(id);
    return employeeService.get(id);
  },

  async setActive(id: string, isActive: boolean, actorId: string) {
    if (id === actorId && !isActive) throw new AppError('No puedes desactivar tu propia cuenta', 400);
    await employeeService.get(id);
    await EmployeeModel.setActive(id, isActive);
    if (!isActive) await RefreshTokenModel.revokeAllForUser(id);
    return employeeService.get(id);
  },

  async resendInvite(id: string) {
    const employee = await employeeService.get(id);
    if (!employee.is_active) throw new AppError('El empleado está inactivo', 400);
    if (employee.last_login_at) throw new AppError('El empleado ya activó su cuenta', 400);
    await authService.sendInvite({ id: employee.id, name: employee.name, email: employee.email });
  },
};