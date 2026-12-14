import { Router } from 'express';
import { employeeController } from '../controllers/employeeController';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';
import { validateBody, validateParams } from '../middlewares/validate';
import { idParamSchema } from '../validators/commonValidators';
import { employeeSchema, employeeStatusSchema } from '../validators/employeeValidators';

const router = Router();

router.use(authenticate, authorize('admin'));

router.get('/', employeeController.list);
router.post('/', validateBody(employeeSchema), employeeController.create);
router.put('/:id', validateParams(idParamSchema), validateBody(employeeSchema), employeeController.update);
router.patch('/:id/status', validateParams(idParamSchema), validateBody(employeeStatusSchema), employeeController.setStatus);
router.post('/:id/resend-invite', validateParams(idParamSchema), employeeController.resendInvite);

export default router;