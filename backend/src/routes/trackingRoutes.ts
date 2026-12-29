import { Router } from 'express';
import { trackingController } from '../controllers/trackingController';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';
import { trackingLimiter } from '../middlewares/rateLimiters';
import { validateBody, validateParams } from '../middlewares/validate';
import { idParamSchema } from '../validators/commonValidators';
import { positionSchema, startShiftSchema } from '../validators/trackingValidators';

const router = Router();
const driver = authorize('truck_owner');

router.use(trackingLimiter, authenticate);

router.get('/live', trackingController.live);

// Solo el encargado de camión comparte su ubicación
router.get('/me', driver, trackingController.mine);
router.post('/shifts', driver, validateBody(startShiftSchema), trackingController.start);
router.post('/shifts/:id/position', driver, validateParams(idParamSchema), validateBody(positionSchema), trackingController.position);

// El permiso (dueño del turno o administrador) se valida en trackingService
router.post('/shifts/:id/stop', validateParams(idParamSchema), trackingController.stop);

export default router;
