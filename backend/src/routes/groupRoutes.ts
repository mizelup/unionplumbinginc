import { Router } from 'express';
import { groupController } from '../controllers/groupController';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';
import { validateBody, validateParams } from '../middlewares/validate';
import { idParamSchema } from '../validators/commonValidators';
import { addMemberSchema, groupSchema } from '../validators/groupValidators';

const router = Router();

router.use(authenticate);

router.get('/', groupController.list); // todos los roles pueden consultarlos
router.post('/', authorize('admin'), validateBody(groupSchema), groupController.create);
router.put('/:id', authorize('admin'), validateParams(idParamSchema), validateBody(groupSchema), groupController.update);
router.delete('/:id', authorize('admin'), validateParams(idParamSchema), groupController.archive);
router.post('/:id/members', authorize('admin'), validateParams(idParamSchema), validateBody(addMemberSchema), groupController.addMember);

export default router;