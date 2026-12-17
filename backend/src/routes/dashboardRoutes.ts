import { Router } from 'express';
import { dashboardController } from '../controllers/dashboardController';
import { authenticate } from '../middlewares/authenticate';

const router = Router();

router.get('/summary', authenticate, dashboardController.summary);

export default router;