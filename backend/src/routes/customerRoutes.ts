import { Router } from 'express';
import { customerController } from '../controllers/customerController';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';
import { validateBody, validateParams, validateQuery } from '../middlewares/validate';
import { idParamSchema } from '../validators/commonValidators';
import { banSchema, customerQuerySchema, customerSchema } from '../validators/customerValidators';

const router = Router();
const editors = authorize('admin', 'warehouse');

router.use(authenticate);

router.get('/', validateQuery(customerQuerySchema), customerController.list);
router.post('/', editors, validateBody(customerSchema), customerController.create);
router.put('/:id', editors, validateParams(idParamSchema), validateBody(customerSchema), customerController.update);

router.post('/:id/ban', authorize('admin'), validateParams(idParamSchema), validateBody(banSchema), customerController.ban);
router.post('/:id/unban', authorize('admin'), validateParams(idParamSchema), customerController.unban);
router.delete('/:id', authorize('admin'), validateParams(idParamSchema), customerController.archive);

export default router;