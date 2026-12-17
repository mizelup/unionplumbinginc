import { pool } from '../config/db';
import type { PriceTier } from '../utils/pricing';

export const PriceTierModel = {
  async findAll() {
    const { rows } = await pool.query<PriceTier>(
      'SELECT min_price, max_price, increment, requires_review FROM price_tiers ORDER BY min_price',
    );
    return rows;
  },
};