import { Router } from 'express';
import { workOrderController } from '../controllers/workOrderController';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';
import { uploadMedia } from '../middlewares/upload';
import { validateBody, validateParams, validateQuery } from '../middlewares/validate';
import { idFileParamSchema, idParamSchema,  } from '../validators/commonValidators';
import {
  decisionSchema, finishSchema, groupAssignSchema, marksSchema, reopenSchema, workOrderQuerySchema, workOrderSchema, materialCheckSchema, machineCheckSchema, calendarQuerySchema
} from '../validators/workOrderValidators';

const router = Router();
const editors = authorize('admin', 'warehouse');

router.use(authenticate);

router.get('/', validateQuery(workOrderQuerySchema), workOrderController.list);
router.get('/calendar', validateQuery(calendarQuerySchema), workOrderController.calendar);
router.get('/:id', validateParams(idParamSchema), workOrderController.get);

// Edición (admin y bodega)
router.post('/', editors, validateBody(workOrderSchema), workOrderController.create);
router.put('/:id', editors, validateParams(idParamSchema), validateBody(workOrderSchema), workOrderController.update);
router.patch('/:id/group', editors, validateParams(idParamSchema), validateBody(groupAssignSchema), workOrderController.setGroup);
router.patch('/:id/marks', editors, validateParams(idParamSchema), validateBody(marksSchema), workOrderController.setMarks);
router.post('/:id/files', editors, validateParams(idParamSchema), uploadMedia, workOrderController.addFile);
router.delete('/:id/files/:fileId', editors, validateParams(idFileParamSchema), workOrderController.removeFile);

// Flujo (el servicio exige ser admin o encargado del grupo asignado)
router.post('/:id/advance', validateParams(idParamSchema), workOrderController.advance);
router.post('/:id/revert', validateParams(idParamSchema), workOrderController.revert);
router.post('/:id/finish', validateParams(idParamSchema), validateBody(finishSchema), workOrderController.finish);
router.post('/:id/reopen', validateParams(idParamSchema), validateBody(reopenSchema), workOrderController.reopen);
router.post('/:id/after-files', validateParams(idParamSchema), uploadMedia, workOrderController.addAfterFile);
router.delete('/:id/after-files/:fileId', validateParams(idFileParamSchema), workOrderController.removeAfterFile);

// Respuesta del cliente a un estimado
router.post('/:id/estimate-decision', validateParams(idParamSchema), validateBody(decisionSchema), workOrderController.decide);
router.post('/material-check', editors, validateBody(materialCheckSchema), workOrderController.materialCheck);
router.post('/machine-check', editors, validateBody(machineCheckSchema), workOrderController.machineCheck);

router.delete('/:id', authorize('admin'), validateParams(idParamSchema), workOrderController.archive);

export default router;