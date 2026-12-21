import { Router } from 'express';
import { truckController } from '../controllers/truckController';
import { authenticate } from '../middlewares/authenticate';
import { validateBody, validateParams, validateQuery } from '../middlewares/validate';
import { idParamSchema } from '../validators/commonValidators';
import { stockMovementSchema, truckItemsQuerySchema } from '../validators/truckValidators';

const router = Router();

router.use(authenticate);

router.get('/', truckController.list);
router.get('/:id', validateParams(idParamSchema), truckController.get);
router.get('/:id/items', validateParams(idParamSchema), validateQuery(truckItemsQuerySchema), truckController.items);
router.get('/:id/movements', validateParams(idParamSchema), truckController.movements);

// El permiso (admin o encargado de ese camión) se valida en truckService
router.post('/:id/load', validateParams(idParamSchema), validateBody(stockMovementSchema), truckController.load);
router.post('/:id/deliver', validateParams(idParamSchema), validateBody(stockMovementSchema), truckController.deliver);

export default router;