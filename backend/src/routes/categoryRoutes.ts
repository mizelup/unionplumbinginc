import { Router } from 'express';
import { categoryController } from '../controllers/categoryController';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';
import { validateBody, validateParams } from '../middlewares/validate';
import { idParamSchema } from '../validators/commonValidators';
import { categorySchema } from '../validators/categoryValidators';

const router = Router();

router.use(authenticate);

router.get('/', categoryController.list);
router.post('/', authorize('admin', 'warehouse'), validateBody(categorySchema), categoryController.create);
router.put('/:id', authorize('admin', 'warehouse'), validateParams(idParamSchema), validateBody(categorySchema), categoryController.update);
router.delete('/:id', authorize('admin', 'warehouse'), validateParams(idParamSchema), categoryController.remove);

export default router;