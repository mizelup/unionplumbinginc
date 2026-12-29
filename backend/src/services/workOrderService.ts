import { AppError } from '../utils/AppError';
import {
  WorkOrderModel, type FilePhase, type OrderData, type OrderFilters, type OverlapRow, type WorkOrderRow,
} from '../models/WorkOrder';
import { CustomerModel } from '../models/Customer';
import { MachineModel } from '../models/Machine';
import { ExternalItemModel, OrderMachineModel } from '../models/OrderResources';
import { WorkGroupModel } from '../models/WorkGroup';
import type { Role } from '../models/User';
import type {
  DecisionInput, FinishInput, MachineCheckInput, MaterialCheckInput, ReopenInput, WorkOrderInput,
} from '../validators/workOrderValidators';
import { storageService } from './storageService';


interface Actor { id: string; role: Role }

const MAX_FILES = 10;
const NEXT = { pending: 'in_truck', in_truck: 'en_route', en_route: 'in_progress' } as const;
const PREV = { in_truck: 'pending', en_route: 'in_truck', in_progress: 'en_route' } as const;

const clean = (v?: string | null) => v?.trim() || null;
const scopeOf = (a: Actor) => (a.role === 'truck_owner' ? a.id : undefined);

// La nota para la empresa es interna: no se envía a los encargados de camión
function view(row: WorkOrderRow, role: Role) {
  if (role !== 'truck_owner') return row;
  const { company_note: _hidden, ...rest } = row;
  return rest;
}

// Cambiar el estado: solo el admin o el encargado del grupo asignado
async function canOperate(order: Pick<WorkOrderRow, 'group_id'>, actor: Actor) {
  if (actor.role === 'admin') return true;
  return !!order.group_id && WorkOrderModel.isLeader(order.group_id, actor.id);
}

async function loadOperable(id: string, actor: Actor) {
  const order = await WorkOrderModel.findById(id);
  if (!order) throw new AppError('Orden no encontrada', 404);
  if (!(await canOperate(order, actor))) {
    throw new AppError('Solo el encargado del grupo asignado puede hacer este cambio', 403);
  }
  return order;
}

function groupOverlaps(rows: OverlapRow[], thisQty?: Map<string, number>) {
  const map = new Map<string, {
    product_id: string; product_name: string; stock: number; this_quantity: number;
    orders: { id: string; number: number; name: string; quantity: number }[];
  }>();
  for (const r of rows) {
    const entry = map.get(r.product_id) ?? {
      product_id: r.product_id, product_name: r.product_name, stock: r.stock,
      this_quantity: r.this_quantity ?? thisQty?.get(r.product_id) ?? 0, orders: [],
    };
    entry.orders.push({ id: r.order_id, number: r.number, name: r.order_name, quantity: r.other_quantity });
    map.set(r.product_id, entry);
  }
  return [...map.values()];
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
    route_plan: i.routePlan ? JSON.stringify(i.routePlan) : null,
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
  if (i.machineIds.length) {
    const found = await MachineModel.check(i.machineIds);
    if (found.length !== i.machineIds.length) throw new AppError('Alguna máquina no existe o está archivada', 400);
    const broken = found.filter((m) => m.status === 'maintenance');
    if (broken.length) {
      throw new AppError(`En mantenimiento, no se puede asignar: ${broken.map((m) => m.name).join(', ')}`, 409);
    }
  }
}

function groupMachineOverlaps(rows: Awaited<ReturnType<typeof OrderMachineModel.overlapsOf>>) {
  const map = new Map<string, {
    machine_id: string; code: string; name: string;
    orders: { id: string; number: number; name: string; group_name: string | null; same_group: boolean }[];
  }>();
  for (const r of rows) {
    const e = map.get(r.machine_id) ?? { machine_id: r.machine_id, code: r.code, name: r.name, orders: [] };
    e.orders.push({ id: r.order_id, number: r.number, name: r.order_name, group_name: r.group_name, same_group: r.same_group });
    map.set(r.machine_id, e);
  }
  return [...map.values()];
}

// Archivo temporal en disco (ver middlewares/upload.ts)
type TempFile = { path: string; size: number };

async function addFileTo(id: string, file: TempFile, phase: FilePhase, folder: string, userId: string) {
  if ((await WorkOrderModel.countFiles(id, phase)) >= MAX_FILES) {
    throw new AppError(`Máximo ${MAX_FILES} archivos por sección`, 409);
  }
  const uploaded = await storageService.uploadMedia(file, folder);
  await WorkOrderModel.addFile(id, { ...uploaded, size: file.size }, phase, userId);
}

async function removeFileFrom(id: string, fileId: string, phase: FilePhase) {
  const file = await WorkOrderModel.findFile(id, fileId, phase);
  if (!file) throw new AppError('Archivo no encontrado', 404);
  await WorkOrderModel.deleteFile(fileId);
  await storageService.remove([file.path]);
}

async function move(order: WorkOrderRow, to: string, actor: Actor) {
  if (!(await WorkOrderModel.transition(order.id, order.status, to, actor.id))) {
    throw new AppError('El estado de la orden cambió. Recárgala e inténtalo de nuevo', 409);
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

 async calendar(
    filters: { from: string; to: string; groupId?: string; unscheduled?: 'true' },
    actor: Actor,
  ) {
    return WorkOrderModel.findCalendar(
      { from: filters.from, to: filters.to, groupId: filters.groupId, unassigned: filters.unscheduled === 'true' },
      scopeOf(actor),
    );
  },

  async get(id: string, actor: Actor) {
    const row = await WorkOrderModel.findById(id, scopeOf(actor));
    if (!row) throw new AppError('Orden no encontrada', 404);

    const [materials, files, events, overlapRows, operable, machines, machineOverlapRows, externalItems] = await Promise.all([
      WorkOrderModel.materials(id),
      WorkOrderModel.files(id),
      WorkOrderModel.events(id),
          row.group_id
        ? WorkOrderModel.overlaps(id, row.group_id, row.scheduled_date)
        : Promise.resolve([] as OverlapRow[]),
      canOperate(row, actor),
      OrderMachineModel.forOrder(id),
      OrderMachineModel.overlapsOf(id, row.scheduled_date, row.group_id),
      ExternalItemModel.forOrder(id),
    ]);
    const urls = await storageService.signedUrls([
      ...files.map((f) => f.path),
      ...materials.map((m) => m.image_path).filter((p): p is string => !!p),
    ]);

    return {
      ...view(row, actor.role),
      can_operate: operable,
      can_decide: operable || actor.role === 'warehouse',
      materials: materials.map(({ image_path, ...m }) => ({
        ...m, image_url: image_path ? (urls.get(image_path) ?? null) : null,
      })),
      files: files.map((f) => ({ id: f.id, kind: f.kind, mime: f.mime, phase: f.phase, url: urls.get(f.path) ?? null })),
      events,
      overlaps: groupOverlaps(overlapRows),
      machines,
      machine_overlaps: groupMachineOverlaps(machineOverlapRows),
      external_items: externalItems,
    };
  },

    // Aviso en vivo desde el formulario: ¿otra orden del mismo grupo y fecha usa estos materiales?
  async materialCheck(input: MaterialCheckInput) {
    if (!input.materials.length) return [];
    const rows = await WorkOrderModel.overlapsFor(
      input.groupId, input.scheduledDate, input.materials.map((m) => m.productId), input.excludeId ?? null,
    );
    return groupOverlaps(rows, new Map(input.materials.map((m) => [m.productId, m.quantity])));
  },

  // Aviso en vivo: ¿la misma máquina está en otra orden ese día? (de este grupo o de otro)
  async machineCheck(input: MachineCheckInput) {
    if (!input.machineIds.length) return [];
    const rows = await OrderMachineModel.overlapsFor(
      input.scheduledDate, input.machineIds, input.excludeId ?? null, input.groupId ?? null,
    );
    return groupMachineOverlaps(rows);
  },

  async create(input: WorkOrderInput, actor: Actor) {
    await assertRefs(input);
    const id = await WorkOrderModel.create(toData(input), input.materials, actor.id, input.machineIds);
    return workOrderService.get(id, actor);
  },

  async update(id: string, input: WorkOrderInput, actor: Actor) {
    const current = await WorkOrderModel.findById(id);
    if (!current) throw new AppError('Orden no encontrada', 404);
    if (current.status === 'finished') throw new AppError('Una orden finalizada no se puede editar', 409);
    await assertRefs(input, current.customer_id);
    await WorkOrderModel.update(id, toData(input), input.materials, input.machineIds);
    return workOrderService.get(id, actor);
  },

  async setGroup(id: string, groupId: string | null, actor: Actor) {
    if (!(await WorkOrderModel.findById(id))) throw new AppError('Orden no encontrada', 404);
    if (groupId && !(await WorkGroupModel.findById(groupId))) throw new AppError('El grupo no existe', 400);
    await WorkOrderModel.setGroup(id, groupId);
    return workOrderService.get(id, actor);
  },

  // Respuesta liviana: solo las marcas (así el cambio se siente inmediato)
  async setMarks(id: string, marks: string[]) {
    const unique = [...new Set(marks)];
    if (!(await WorkOrderModel.setMarks(id, unique))) throw new AppError('Orden no encontrada', 404);
    return unique;
  },

  async archive(id: string) {
    if (!(await WorkOrderModel.archive(id))) throw new AppError('Orden no encontrada', 404);
  },

  // ── Flujo de estados ────────────────────────────────────────────────────────
  async advance(id: string, actor: Actor) {
    const order = await loadOperable(id, actor);
    if (!order.group_id) throw new AppError('Asigna un grupo antes de cambiar el estado', 409);
    const next = NEXT[order.status as keyof typeof NEXT];
    if (!next) {
      throw new AppError(
        order.status === 'in_progress' ? 'Para terminar usa "Finalizar orden"' : 'La orden ya está finalizada',
        409,
      );
    }
    await move(order, next, actor);
    return workOrderService.get(id, actor);
  },

  async revert(id: string, actor: Actor) {
    const order = await loadOperable(id, actor);
    const prev = PREV[order.status as keyof typeof PREV];
    if (!prev) throw new AppError('No hay un paso anterior', 409);
    await move(order, prev, actor);
    return workOrderService.get(id, actor);
  },

  async finish(id: string, input: FinishInput, actor: Actor) {
    const order = await loadOperable(id, actor);
    if (order.status !== 'in_progress') throw new AppError('Solo se puede finalizar una orden en progreso', 409);
    const ok = await WorkOrderModel.finish(
      id,
      {
        entryTime: input.entryTime,
        exitTime: input.exitTime,
        price: input.priceMode === 'amount' ? (input.price ?? null) : null,
        pending: input.priceMode === 'pending',
      },
      actor.id,
      input.externalItems.map((e) => ({ kind: e.kind, name: e.name.trim(), quantity: e.quantity, origin: e.origin.trim() })),
    );
    if (!ok) throw new AppError('El estado de la orden cambió. Recárgala e inténtalo de nuevo', 409);
    return workOrderService.get(id, actor);
  },

  async reopen(id: string, input: ReopenInput, actor: Actor) {
    const order = await loadOperable(id, actor);
    if (order.estimate_decision === 'accepted') {
      throw new AppError('Este estimado ya generó una orden de reparación y no se puede reabrir', 409);
    }
    if (!(await WorkOrderModel.reopen(id, input.scheduledDate, input.reason, actor.id))) {
      throw new AppError('Solo se puede reabrir una orden finalizada', 409);
    }
    return workOrderService.get(id, actor);
  },

  // ── Respuesta del cliente a un estimado ─────────────────────────────────────
  async decide(id: string, input: DecisionInput, actor: Actor) {
    const order = await WorkOrderModel.findById(id);
    if (!order) throw new AppError('Orden no encontrada', 404);
    if (actor.role !== 'admin' && actor.role !== 'warehouse' && !(await canOperate(order, actor))) {
      throw new AppError('No tienes permiso para registrar la respuesta del cliente', 403);
    }
    if (order.order_kind !== 'estimate' || order.status !== 'finished') {
      throw new AppError('Solo los estimados finalizados esperan respuesta del cliente', 409);
    }
    if (input.decision === 'accepted') {
      if (input.groupId && !(await WorkGroupModel.findById(input.groupId))) throw new AppError('El grupo no existe', 400);
      if (order.customer_id) {
        const customer = await CustomerModel.findById(order.customer_id);
        if (customer?.is_banned) throw new AppError('Esta propiedad está vetada y no puede recibir órdenes', 409);
      }
    }
    const result = await WorkOrderModel.decide(
      id,
      input.decision,
      clean(input.note),
      input.decision === 'accepted' ? { date: input.scheduledDate!, groupId: input.groupId ?? null } : undefined,
      actor.id,
    );
    if (!result.ok) {
      throw new AppError(
        result.reason === 'state'
          ? 'La respuesta del cliente ya estaba registrada. Recarga la orden'
          : 'No se pudo registrar la respuesta',
        409,
      );
    }
    return { order: await workOrderService.get(id, actor), followUpId: result.followUpId };
  },

  // ── Archivos: "antes" (admin/bodega) y "después" (encargado del grupo) ──────
  async addFile(id: string, file: TempFile, actor: Actor) {
    if (!(await WorkOrderModel.findById(id))) throw new AppError('Orden no encontrada', 404);
    await addFileTo(id, file, 'before', `work-orders/${id}`, actor.id);
    return workOrderService.get(id, actor);
  },

  async removeFile(id: string, fileId: string, actor: Actor) {
    await removeFileFrom(id, fileId, 'before');
    return workOrderService.get(id, actor);
  },

  async addAfterFile(id: string, file: TempFile, actor: Actor) {
    const order = await loadOperable(id, actor);
    if (order.status !== 'in_progress' && order.status !== 'finished') {
      throw new AppError('Las fotos del después se agregan cuando el trabajo está en progreso o finalizado', 409);
    }
    await addFileTo(id, file, 'after', `work-orders/${id}/after`, actor.id);
    return workOrderService.get(id, actor);
  },

  async removeAfterFile(id: string, fileId: string, actor: Actor) {
    await loadOperable(id, actor);
    await removeFileFrom(id, fileId, 'after');
    return workOrderService.get(id, actor);
  },
};