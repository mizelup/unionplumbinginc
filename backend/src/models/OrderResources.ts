import type { PoolClient } from 'pg';
import { pool } from '../config/db';

// Maquinaria asignada a una orden y materiales/maquinaria usados que no están en el inventario

export interface OrderMachineRow {
  machine_id: string;
  code: string;
  name: string;
  serial: string | null;
  status: 'available' | 'maintenance';
}

export interface MachineOverlapRow {
  machine_id: string;
  code: string;
  name: string;
  order_id: string;
  number: number;
  order_name: string;
  group_name: string | null;
  same_group: boolean;
}

export interface ExternalItem { kind: 'material' | 'machine'; name: string; quantity: number; origin: string }

export const OrderMachineModel = {
  async replace(c: PoolClient, orderId: string, machineIds: string[]) {
    await c.query('DELETE FROM work_order_machines WHERE order_id = $1::uuid', [orderId]);
    if (!machineIds.length) return;
    await c.query(
      `INSERT INTO work_order_machines (order_id, machine_id) SELECT $1::uuid, unnest($2::uuid[])`,
      [orderId, machineIds],
    );
  },

  async copy(c: PoolClient, fromId: string, toId: string) {
    await c.query(
      `INSERT INTO work_order_machines (order_id, machine_id) SELECT $2::uuid, machine_id FROM work_order_machines WHERE order_id = $1::uuid`,
      [fromId, toId],
    );
  },

  async forOrder(orderId: string) {
    const { rows } = await pool.query<OrderMachineRow>(
      `SELECT m.id AS machine_id, m.code, m.name, m.serial, m.status
       FROM work_order_machines wm JOIN machines m ON m.id = wm.machine_id
       WHERE wm.order_id = $1::uuid ORDER BY m.name`,
      [orderId],
    );
    return rows;
  },

  // Máquinas de esta orden que otra orden activa usa el mismo día (de cualquier grupo)
  async overlapsOf(orderId: string, date: string, groupId: string | null) {
    const { rows } = await pool.query<MachineOverlapRow>(
      `SELECT m.id AS machine_id, m.code, m.name, o2.id AS order_id, o2.number, o2.name AS order_name, g.name AS group_name,
              (o2.group_id IS NOT NULL AND o2.group_id IS NOT DISTINCT FROM $3::uuid) AS same_group
       FROM work_order_machines wm
       JOIN machines m ON m.id = wm.machine_id
       JOIN work_order_machines wm2 ON wm2.machine_id = wm.machine_id AND wm2.order_id <> wm.order_id
       JOIN work_orders o2 ON o2.id = wm2.order_id AND o2.is_active AND o2.scheduled_date = $2::date
       LEFT JOIN work_groups g ON g.id = o2.group_id
       WHERE wm.order_id = $1::uuid
       ORDER BY m.name, o2.number`,
      [orderId, date, groupId],
    );
    return rows;
  },

  // Lo mismo para una orden que todavía no está guardada (aviso en vivo del formulario)
  async overlapsFor(date: string, machineIds: string[], excludeId: string | null, groupId: string | null) {
    const { rows } = await pool.query<MachineOverlapRow>(
      `SELECT m.id AS machine_id, m.code, m.name, o2.id AS order_id, o2.number, o2.name AS order_name, g.name AS group_name,
              (o2.group_id IS NOT NULL AND o2.group_id IS NOT DISTINCT FROM $4::uuid) AS same_group
       FROM work_order_machines wm2
       JOIN machines m ON m.id = wm2.machine_id
       JOIN work_orders o2 ON o2.id = wm2.order_id AND o2.is_active AND o2.scheduled_date = $1::date
       LEFT JOIN work_groups g ON g.id = o2.group_id
       WHERE wm2.machine_id = ANY($2::uuid[]) AND ($3::uuid IS NULL OR o2.id <> $3::uuid)
       ORDER BY m.name, o2.number`,
      [date, machineIds, excludeId, groupId],
    );
    return rows;
  },
};

export const ExternalItemModel = {
  async replace(c: PoolClient, orderId: string, items: ExternalItem[]) {
    await c.query('DELETE FROM work_order_external_items WHERE order_id = $1::uuid', [orderId]);
    if (!items.length) return;
    await c.query(
      `INSERT INTO work_order_external_items (order_id, kind, name, quantity, origin)
       SELECT $1::uuid, unnest($2::text[]), unnest($3::text[]), unnest($4::int[]), unnest($5::text[])`,
      [orderId, items.map((i) => i.kind), items.map((i) => i.name), items.map((i) => i.quantity), items.map((i) => i.origin)],
    );
  },

  async forOrder(orderId: string) {
    const { rows } = await pool.query<ExternalItem & { id: string }>(
      `SELECT id, kind, name, quantity, origin FROM work_order_external_items WHERE order_id = $1::uuid ORDER BY kind, name`,
      [orderId],
    );
    return rows;
  },
};
