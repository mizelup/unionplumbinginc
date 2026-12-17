import { AppError } from '../utils/AppError';
import {
  WorkOrderModel, type OrderData, type OrderFilters, type WorkOrderRow,
} from '../models/WorkOrder';
import { CustomerModel } from '../models/Customer';
import { WorkGroupModel } from '../models/WorkGroup';
import type { Role } from '../models/User';
import type { WorkOrderInput } from '../validators/workOrderValidators';
import { storageService } from './storageService';

interface Actor { id: string; role: Role }

const MAX_FILES = 10;
const clean = (v?: string) => v?.trim() || null;
const scopeOf = (a: Actor) => (a.role === 'truck_owner' ? a.id : undefined);

// La nota para la empresa es interna: no se envía a los encargados de camión
function view(row: WorkOrderRow, role: Role) {
  if (role !== 'truck_owner') return row;
  const { company_note: _hidden, ...rest } = row;
  return rest;
}

function toData(i: WorkOrderInput): OrderData {
  const normal = i.serviceMode === 'normal';
  return {
    name: i.name.trim(),
    description: clean(i.description),
    service_mode: i.serviceMode,
    customer_id: normal ? (i.customerId ?? null) : null,
    sub_company: normal ? null : clean(i.subCompany),
    sub_phone: normal ? null : clean(i.subPhone),
    sub_by: normal ? null : clean(i.subBy),
    sub_address: normal ? null : clean(i.subAddress),
    order_kind: i.orderKind,
    estimate_work_type: i.orderKind === 'estimate' ? clean(i.estimateWorkType) : null,
    service_type: i.serviceType,
    plumbing_type: i.serviceType === 'plumbing' ? (i.plumbingType ?? null) : null,
    scheduled_date: i.scheduledDate,
    start_time: i.startTime ?? null,
    route: i.route ?? null,
    office_order_by: clean(i.officeOrderBy),
    union_order_by: clean(i.unionOrderBy),
    management: clean(i.management),
    property_emergency: i.propertyEmergency,
    union_emergency: i.unionEmergency,
    union_emergency_type: i.unionEmergency ? (i.unionEmergencyType ?? null) : null,
    employee_note: clean(i.employeeNote),
    company_note: clean(i.companyNote),
    group_id: i.groupId ?? null,
  };
}

async function assertRefs(i: WorkOrderInput, currentCustomerId?: string | null) {
  if (i.serviceMode === 'normal' && i.customerId && i.customerId !== currentCustomerId) {
    const customer = await CustomerModel.findById(i.customerId);
    if (!customer) throw new AppError('La propiedad no existe', 400);
    if (customer.is_banned) throw new AppError('Esta propiedad está vetada y no puede recibir órdenes', 409);
  }
  if (i.groupId && !(await WorkGroupModel.findById(i.groupId))) throw new AppError('El grupo no existe', 400);
  const ids = i.materials.map((m) => m.productId);
  if (ids.length && (await WorkOrderModel.activeProductCount(ids)) !== ids.length) {
    throw new AppError('Algún material no existe o está archivado', 400);
  }
}

export const workOrderService = {
  async list(filters: OrderFilters, actor: Actor) {
    const scope = scopeOf(actor);
    const [{ rows, total }, stats] = await Promise.all([
      WorkOrderModel.findPage(filters, scope),
      WorkOrderModel.stats(scope),
    ]);
    return {
      items: rows.map((r) => view(r, actor.role)),
      total, page: filters.page, pageSize: filters.pageSize, stats,
    };
  },

  async get(id: string, actor: Actor) {
    const row = await WorkOrderModel.findById(id, scopeOf(actor));
    if (!row) throw new AppError('Orden no encontrada', 404);

    const [materials, files] = await Promise.all([WorkOrderModel.materials(id), WorkOrderModel.files(id)]);
    const urls = await storageService.signedUrls([
      ...files.map((f) => f.path),
      ...materials.map((m) => m.image_path).filter((p): p is string => !!p),
    ]);

    return {
      ...view(row, actor.role),
      materials: materials.map(({ image_path, ...m }) => ({
        ...m, image_url: image_path ? (urls.get(image_path) ?? null) : null,
      })),
      files: files.map((f) => ({ id: f.id, kind: f.kind, mime: f.mime, url: urls.get(f.path) ?? null })),
    };
  },

  async create(input: WorkOrderInput, actor: Actor) {
    await assertRefs(input);
    const id = await WorkOrderModel.create(toData(input), input.materials, actor.id);
    return workOrderService.get(id, actor);
  },

  async update(id: string, input: WorkOrderInput, actor: Actor) {
    const current = await WorkOrderModel.findById(id);
    if (!current) throw new AppError('Orden no encontrada', 404);
    if (current.status === 'finished') throw new AppError('Una orden finalizada no se puede editar', 409);
    await assertRefs(input, current.customer_id);
    await WorkOrderModel.update(id, toData(input), input.materials);
    return workOrderService.get(id, actor);
  },

  async setGroup(id: string, groupId: string | null, actor: Actor) {
    if (!(await WorkOrderModel.findById(id))) throw new AppError('Orden no encontrada', 404);
    if (groupId && !(await WorkGroupModel.findById(groupId))) throw new AppError('El grupo no existe', 400);
    await WorkOrderModel.setGroup(id, groupId);
    return workOrderService.get(id, actor);
  },

  async setMarks(id: string, marks: string[], actor: Actor) {
    if (!(await WorkOrderModel.findById(id))) throw new AppError('Orden no encontrada', 404);
    await WorkOrderModel.setMarks(id, [...new Set(marks)]);
    return workOrderService.get(id, actor);
  },

  async archive(id: string) {
    if (!(await WorkOrderModel.archive(id))) throw new AppError('Orden no encontrada', 404);
  },

  async addFile(id: string, file: Buffer, actor: Actor) {
    if (!(await WorkOrderModel.findById(id))) throw new AppError('Orden no encontrada', 404);
    if ((await WorkOrderModel.countFiles(id)) >= MAX_FILES) {
      throw new AppError(`Máximo ${MAX_FILES} archivos por orden`, 409);
    }
    const uploaded = await storageService.uploadMedia(file, `work-orders/${id}`);
    await WorkOrderModel.addFile(id, { ...uploaded, size: file.length }, actor.id);
    return workOrderService.get(id, actor);
  },

  async removeFile(id: string, fileId: string, actor: Actor) {
    const file = await WorkOrderModel.findFile(id, fileId);
    if (!file) throw new AppError('Archivo no encontrado', 404);
    await WorkOrderModel.deleteFile(fileId);
    await storageService.remove([file.path]);
    return workOrderService.get(id, actor);
  },
};