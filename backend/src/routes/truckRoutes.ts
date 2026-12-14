import { Router } from 'express';
import { truckController } from '../controllers/truckController';
import { authenticate } from '../middlewares/authenticate';

const router = Router();

router.get('/', authenticate, truckController.list);

export default router;