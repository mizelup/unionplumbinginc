import { Router } from 'express';
import { workOrderController } from '../controllers/workOrderController';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';
import { uploadMedia } from '../middlewares/upload';
import { validateBody, validateParams, validateQuery } from '../middlewares/validate';
import { idFileParamSchema, idParamSchema } from '../validators/commonValidators';
import {
  groupAssignSchema, marksSchema, workOrderQuerySchema, workOrderSchema,
} from '../validators/workOrderValidators';

const router = Router();
const editors = authorize('admin', 'warehouse');

router.use(authenticate);

router.get('/', validateQuery(workOrderQuerySchema), workOrderController.list);
router.get('/:id', validateParams(idParamSchema), workOrderController.get);

router.post('/', editors, validateBody(workOrderSchema), workOrderController.create);
router.put('/:id', editors, validateParams(idParamSchema), validateBody(workOrderSchema), workOrderController.update);
router.patch('/:id/group', editors, validateParams(idParamSchema), validateBody(groupAssignSchema), workOrderController.setGroup);
router.patch('/:id/marks', editors, validateParams(idParamSchema), validateBody(marksSchema), workOrderController.setMarks);

router.post('/:id/files', editors, validateParams(idParamSchema), uploadMedia, workOrderController.addFile);
router.delete('/:id/files/:fileId', editors, validateParams(idFileParamSchema), workOrderController.removeFile);

router.delete('/:id', authorize('admin'), validateParams(idParamSchema), workOrderController.archive);

export default router;