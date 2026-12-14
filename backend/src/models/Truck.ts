import { pool } from '../config/db';

export interface TruckRow {
  id: string;
  number: number;
  is_active: boolean;
  owners: { id: string; name: string }[];
}

export const TruckModel = {
  async findAll() {
    const { rows } = await pool.query<TruckRow>(
      `SELECT t.id, t.number, t.is_active,
              COALESCE((SELECT json_agg(json_build_object('id', u.id, 'name', u.name) ORDER BY u.name)
                        FROM truck_assignments ta JOIN users u ON u.id = ta.user_id
                        WHERE ta.truck_id = t.id AND u.is_active), '[]'::json) AS owners
       FROM trucks t ORDER BY t.number`,
    );
    return rows;
  },
};