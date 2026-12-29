import { z } from 'zod';
import { isoDate } from './commonValidators';

export const SERVICE_TYPES = [
  'electricity', 'boiler', 'plumbing', 'jet_service', 'snake_service', 'construction_bombs', 'gas_city_inspections',
] as const;
export const PLUMBING_TYPES = ['boiler', 'interior_drain', 'exterior', 'pressure_interior', 'pressure_exterior'] as const;
export const MARKS = ['rejected', 'incomplete', 'unpaid', 'paid'] as const;
export const STATUSES = ['pending', 'in_truck', 'en_route', 'in_progress', 'finished'] as const;


const opt = (max: number) => z.string().trim().max(max).optional();
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida');

export const workOrderSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    description: opt(3000),
    serviceMode: z.enum(['normal', 'subcontract']),
    customerId: z.string().uuid().optional(),
    subCompany: opt(150),
    subPhone: opt(30),
    subBy: opt(120),
    subAddress: opt(250),
    orderKind: z.enum(['estimate', 'repair']),
    estimateWorkType: opt(150),
    serviceType: z.enum(SERVICE_TYPES),
    plumbingType: z.enum(PLUMBING_TYPES).optional(),
    scheduledDate: isoDate,
    startTime: hhmm.optional(),
    route: z.enum(['01', '02', '03']).optional(),
    // orden a seguir elegido en el buscador de rutas (null = quitarlo)
    routePlan: z
      .object({
        stops: z.array(z.object({ name: z.string().trim().min(1).max(200), address: z.string().trim().max(400), lat: z.number().min(-90).max(90).optional(), lng: z.number().min(-180).max(180).optional() })).min(2).max(12),
        duration_min: z.number().int().min(0).max(100000),
        distance_km: z.number().min(0).max(100000),
        delay_min: z.number().int().min(0).max(100000).default(0),
        round_trip: z.boolean().default(false),
      })
      .nullable()
      .optional(),
    officeOrderBy: opt(120),
    unionOrderBy: opt(120),
    management: opt(120),
    propertyEmergency: z.boolean().default(false),
    unionEmergency: z.boolean().default(false),
    unionEmergencyType: z.enum(['after_hours', 'company_covered']).optional(),
    employeeNote: opt(2000),
    companyNote: opt(2000),
    groupId: z.string().uuid().nullable().optional(),
    materials: z
      .array(z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1).max(100000) }))
      .max(60)
      .default([]),
    machineIds: z.array(z.string().uuid()).max(30).default([]),
  })
  .superRefine((d, ctx) => {
    const need = (ok: boolean, path: string, message: string) => {
      if (!ok) ctx.addIssue({ code: 'custom', path: [path], message });
    };
    if (d.serviceMode === 'normal') {
      need(!!d.customerId, 'customerId', 'Selecciona la propiedad');
    } else {
      need(!!d.subCompany, 'subCompany', 'Indica la compañía');
      need(!!d.subBy, 'subBy', 'Indica quién subcontrata');
    }
    if (d.orderKind === 'estimate') need(!!d.estimateWorkType, 'estimateWorkType', 'Indica el tipo de trabajo');
    if (d.serviceType === 'plumbing') need(!!d.plumbingType, 'plumbingType', 'Selecciona el tipo de plomería');
    if (d.unionEmergency) need(!!d.unionEmergencyType, 'unionEmergencyType', 'Indica el tipo de emergencia');
    need(new Set(d.materials.map((m) => m.productId)).size === d.materials.length, 'materials', 'Hay materiales repetidos');
    need(new Set(d.machineIds).size === d.machineIds.length, 'machineIds', 'Hay maquinaria repetida');
  });

export type WorkOrderInput = z.infer<typeof workOrderSchema>;

export const groupAssignSchema = z.object({ groupId: z.string().uuid().nullable() });

export const marksSchema = z
  .object({ marks: z.array(z.enum(MARKS)).max(4) })
  .refine((d) => !(d.marks.includes('paid') && d.marks.includes('unpaid')), {
    message: 'Una orden no puede estar pagada y no pagada a la vez',
    path: ['marks'],
  });

export const workOrderQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(STATUSES).optional(),
  groupId: z.string().uuid().optional(),
  customerId: z.string().uuid().optional(),
  serviceType: z.enum(SERVICE_TYPES).optional(),
  mark: z.enum(MARKS).optional(),
  decision: z.enum(['pending', 'accepted', 'rejected']).optional(),
  unscheduled: z.enum(['true']).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

// ── Flujo de la orden ─────────────────────────────────────────────────────────
export const finishSchema = z
  .object({
    entryTime: hhmm,
    exitTime: hhmm,
    priceMode: z.enum(['amount', 'pending']),
    price: z.number().min(0).max(10_000_000).optional(),
    // Lo usado que NO está en el inventario, y de dónde salió
    externalItems: z
      .array(z.object({
        kind: z.enum(['material', 'machine']),
        name: z.string().trim().min(2, 'Indica el nombre').max(150),
        quantity: z.number().int().min(1).max(100000),
        origin: z.string().trim().min(2, 'Indica de dónde salió (tienda o lugar)').max(200),
      }))
      .max(30)
      .default([]),
  })
  .superRefine((d, ctx) => {
    if (d.priceMode !== 'amount') return;
    if (d.price === undefined) ctx.addIssue({ code: 'custom', path: ['price'], message: 'Indica el precio' });
    else if (Math.round(d.price * 100) / 100 !== d.price) {
      ctx.addIssue({ code: 'custom', path: ['price'], message: 'El precio admite máximo 2 decimales' });
    }
  });

export const reopenSchema = z.object({
  reason: z.string().trim().min(3, 'Indica el motivo').max(500),
  scheduledDate: isoDate,
});

export const decisionSchema = z
  .object({
    decision: z.enum(['accepted', 'rejected', 'pending']),
    scheduledDate: isoDate.optional(),
    groupId: z.string().uuid().nullable().optional(),
    note: z.string().trim().max(500).optional(),
  })
  .superRefine((d, ctx) => {
    if (d.decision === 'accepted' && !d.scheduledDate) {
      ctx.addIssue({ code: 'custom', path: ['scheduledDate'], message: 'Indica la fecha de la reparación' });
    }
  });

export type FinishInput = z.infer<typeof finishSchema>;
export type ReopenInput = z.infer<typeof reopenSchema>;
export type DecisionInput = z.infer<typeof decisionSchema>;
export const materialCheckSchema = z.object({
  groupId: z.string().uuid(),
  scheduledDate: isoDate,
  excludeId: z.string().uuid().optional(),
  materials: z
    .array(z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1).max(100000) }))
    .max(60),
});
export type MaterialCheckInput = z.infer<typeof materialCheckSchema>;

const MAX_CALENDAR_DAYS = 62;

export const calendarQuerySchema = z
  .object({
    from: isoDate,
    to: isoDate,
    groupId: z.string().uuid().optional(),
    unscheduled: z.enum(['true']).optional(), // solo órdenes sin grupo asignado
  })
  .refine((v) => v.to >= v.from, { message: 'La fecha final no puede ser anterior a la inicial', path: ['to'] })
  .refine(
    (v) => (Date.parse(v.to) - Date.parse(v.from)) / 86_400_000 <= MAX_CALENDAR_DAYS,
    { message: `El rango máximo es de ${MAX_CALENDAR_DAYS} días`, path: ['to'] },
  );
export const machineCheckSchema = z.object({
  scheduledDate: isoDate,
  groupId: z.string().uuid().nullable().optional(),
  excludeId: z.string().uuid().optional(),
  machineIds: z.array(z.string().uuid()).max(30),
});
export type MachineCheckInput = z.infer<typeof machineCheckSchema>;
