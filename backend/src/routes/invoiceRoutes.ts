import { Router } from 'express';
import { invoiceController } from '../controllers/invoiceController';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';
import { validateBody, validateParams, validateQuery } from '../middlewares/validate';
import { idParamSchema } from '../validators/commonValidators';
import { amountSchema, assignSchema, invoiceQuerySchema, salesQuerySchema } from '../validators/invoiceValidators';

const router = Router();
const admin = authorize('admin');

router.use(authenticate);

// Rutas fijas ANTES de /:id (validateParams solo acepta uuid)
router.get('/summary', admin, invoiceController.summary);
router.get('/sales', admin, validateQuery(salesQuerySchema), invoiceController.sales);

// Mis facturas: el servicio filtra por los grupos del usuario
router.get('/mine', authorize('truck_owner'), validateQuery(invoiceQuerySchema), invoiceController.list);

router.get('/', admin, validateQuery(invoiceQuerySchema), invoiceController.list);
router.get('/:id', validateParams(idParamSchema), invoiceController.get);
router.get('/:id/pdf', validateParams(idParamSchema), invoiceController.pdf);

router.post('/:id/pay', admin, validateParams(idParamSchema), invoiceController.pay);
router.post('/:id/unpay', admin, validateParams(idParamSchema), invoiceController.unpay);
router.patch('/:id/assign', admin, validateParams(idParamSchema), validateBody(assignSchema), invoiceController.assign);
router.post('/:id/unassign', admin, validateParams(idParamSchema), invoiceController.unassign);
router.patch('/:id/amount', admin, validateParams(idParamSchema), validateBody(amountSchema), invoiceController.setAmount);

export default router;
