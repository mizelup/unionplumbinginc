import { pool, withTransaction } from '../config/db';

export type ShiftKind = 'shift' | 'trip';

export interface ShiftRow {
  id: string;
  truck_id: string;
  truck_number: number;
  user_id: string;
  user_name: string;
  order_id: string | null;
  order_number: number | null;
  order_name: string | null;
  kind: ShiftKind;
  started_at: Date;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  // Segundos calculados por la base de datos: así no importa si un reloj está mal
  located_ago: number | null;
  seen_ago: number | null;
}

interface StartData { truckId: string; userId: string; kind: ShiftKind; orderId: string | null }

// Un turno olvidado se cierra solo después de este tiempo
const MAX_HOURS = 12;

const SELECT = `
  SELECT s.id, s.truck_id, t.number AS truck_number, s.user_id, u.name AS user_name,
         s.order_id, wo.number AS order_number, wo.name AS order_name, s.kind, s.started_at,
         s.lat, s.lng, s.accuracy,
         GREATEST(0, EXTRACT(EPOCH FROM now() - s.located_at))::int AS located_ago,
         GREATEST(0, EXTRACT(EPOCH FROM now() - s.last_seen_at))::int AS seen_ago
  FROM truck_shifts s
  JOIN trucks t ON t.id = s.truck_id
  JOIN users u ON u.id = s.user_id
  LEFT JOIN work_orders wo ON wo.id = s.order_id
  WHERE s.ended_at IS NULL AND s.started_at > now() - interval '${MAX_HOURS} hours'`;

// Al terminar se borra la ubicación
const END = 'UPDATE truck_shifts SET ended_at = now(), lat = NULL, lng = NULL, accuracy = NULL, located_at = NULL';

export const TruckShiftModel = {
  async closeExpired() {
    await pool.query(`${END} WHERE ended_at IS NULL AND started_at <= now() - interval '${MAX_HOURS} hours'`);
  },

  // userId: solo el turno de esa persona
  async findActive(userId?: string) {
    const { rows } = await pool.query<ShiftRow>(
      `${SELECT} ${userId ? 'AND s.user_id = $1::uuid' : ''} ORDER BY t.number`,
      userId ? [userId] : [],
    );
    return rows;
  },

  async findActiveById(id: string) {
    const { rows } = await pool.query<ShiftRow>(`${SELECT} AND s.id = $1::uuid`, [id]);
    return rows[0] ?? null;
  },

  async trucksOf(userId: string) {
    const { rows } = await pool.query<{ id: string; number: number }>(
      `SELECT t.id, t.number FROM truck_assignments ta JOIN trucks t ON t.id = ta.truck_id
       WHERE ta.user_id = $1::uuid AND t.is_active ORDER BY t.number`,
      [userId],
    );
    return rows;
  },

  // Si la persona ya tenía un turno (por ejemplo en otro teléfono), el nuevo lo reemplaza
  async start(d: StartData) {
    return withTransaction(async (c) => {
      await c.query(`${END} WHERE ended_at IS NULL AND user_id = $1::uuid`, [d.userId]);
      const { rows } = await c.query<{ id: string }>(
        `INSERT INTO truck_shifts (truck_id, user_id, kind, order_id)
         VALUES ($1::uuid, $2::uuid, $3::text, $4::uuid) RETURNING id`,
        [d.truckId, d.userId, d.kind, d.orderId],
      );
      return rows[0].id;
    });
  },

  // false = el turno ya terminó o no es de esa persona
  async savePosition(id: string, userId: string, p: { lat: number; lng: number; accuracy: number; ageSec: number }) {
    const { rowCount } = await pool.query(
      `UPDATE truck_shifts
       SET lat = $3::float8, lng = $4::float8, accuracy = $5::real,
           located_at = now() - make_interval(secs => $6::float8), last_seen_at = now()
       WHERE id = $1::uuid AND user_id = $2::uuid AND ended_at IS NULL
         AND started_at > now() - interval '${MAX_HOURS} hours'`,
      [id, userId, p.lat, p.lng, p.accuracy, p.ageSec],
    );
    return !!rowCount;
  },

  async end(id: string) {
    await pool.query(`${END} WHERE id = $1::uuid AND ended_at IS NULL`, [id]);
  },
};
