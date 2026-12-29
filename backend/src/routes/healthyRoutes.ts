import { Router } from 'express';
import { pool } from '../config/db';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';

const router = Router();

// La revisión de Render (/api/health/live) está en app.ts, antes de los límites de peticiones
router.get('/', async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok' });
});

// Para ajustar TRUST_PROXY_HOPS después de desplegar: `ip` debe ser tu IP pública
router.get('/ip', authenticate, authorize('admin'), (req, res) => {
  res.json({ ip: req.ip, forwarded: req.get('x-forwarded-for') ?? null });
});

export default router;
