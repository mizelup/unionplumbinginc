import { Router } from 'express';
import { pool } from '../config/db';

const router = Router();

router.get('/', async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok' });
});

export default router;