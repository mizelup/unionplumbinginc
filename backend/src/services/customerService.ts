import { AppError } from '../utils/AppError';
import { CustomerModel, type CustomerData, type CustomerFilters } from '../models/Customer';

interface CustomerInput {
  contactName?: string;
  propertyName?: string;
  phone?: string;
  email?: string;
  address?: string;
  doorNumber?: string;
}

const clean = (v?: string) => v?.trim() || null;

const toData = (i: CustomerInput): CustomerData => ({
  contactName: clean(i.contactName),
  propertyName: clean(i.propertyName),
  phone: clean(i.phone),
  email: clean(i.email),
  address: clean(i.address),
  doorNumber: clean(i.doorNumber),
});

export const customerService = {
  async list(filters: CustomerFilters) {
    const [{ rows, total }, stats] = await Promise.all([CustomerModel.findPage(filters), CustomerModel.stats()]);
    return {
      items: rows,
      total,
      page: filters.page,
      pageSize: filters.pageSize,
      stats, // open_orders se conecta en la Fase 5
    };
  },

  async get(id: string) {
    const customer = await CustomerModel.findById(id);
    if (!customer) throw new AppError('Cliente no encontrado', 404);
    return customer;
  },

  async create(input: CustomerInput, userId: string) {
    return customerService.get(await CustomerModel.create(toData(input), userId));
  },

  async update(id: string, input: CustomerInput) {
    await customerService.get(id);
    await CustomerModel.update(id, toData(input));
    return customerService.get(id);
  },

  async ban(id: string, reason: string, userId: string) {
    await customerService.get(id);
    if (!(await CustomerModel.ban(id, reason, userId))) throw new AppError('El cliente ya está vetado', 409);
    return customerService.get(id);
  },

  async unban(id: string) {
    await customerService.get(id);
    if (!(await CustomerModel.unban(id))) throw new AppError('El cliente no está vetado', 409);
    return customerService.get(id);
  },

  async archive(id: string) {
    if (!(await CustomerModel.archive(id))) throw new AppError('Cliente no encontrado', 404);
  },
};