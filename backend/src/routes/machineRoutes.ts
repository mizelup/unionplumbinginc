import { Router } from 'express';
import { machineController } from '../controllers/machineController';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';
import { validateBody, validateParams, validateQuery } from '../middlewares/validate';
import { idParamSchema } from '../validators/commonValidators';
import { machineQuerySchema, machineSchema } from '../validators/machineValidators';

const router = Router();
const editors = authorize('admin', 'warehouse');

router.use(authenticate);

router.get('/', validateQuery(machineQuerySchema), machineController.list);
router.post('/', editors, validateBody(machineSchema), machineController.create);
router.put('/:id', editors, validateParams(idParamSchema), validateBody(machineSchema), machineController.update);
router.delete('/:id', authorize('admin'), validateParams(idParamSchema), machineController.archive);

export default router;
