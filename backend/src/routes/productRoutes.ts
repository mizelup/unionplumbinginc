import { Router } from 'express';
import { productController } from '../controllers/productController';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';
import { uploadImage } from '../middlewares/upload';
import { validateBody, validateParams, validateQuery } from '../middlewares/validate';
import { idParamSchema } from '../validators/commonValidators';
import {
  approveReviewSchema, previewQuerySchema, productQuerySchema, productSchema,
} from '../validators/productValidators';

const router = Router();
const editors = authorize('admin', 'warehouse');

router.use(authenticate);

router.get('/', validateQuery(productQuerySchema), productController.list);
router.get('/suppliers', editors, productController.suppliers);
router.get('/price-preview', editors, validateQuery(previewQuerySchema), productController.pricePreview);
router.get('/:id/price-history', editors, validateParams(idParamSchema), productController.priceHistory);

router.post('/', editors, validateBody(productSchema), productController.create);
router.put('/:id', editors, validateParams(idParamSchema), validateBody(productSchema), productController.update);
router.delete('/:id', authorize('admin'), validateParams(idParamSchema), productController.archive);

router.post('/:id/approve-review', authorize('admin'), validateParams(idParamSchema), validateBody(approveReviewSchema), productController.approveReview);
router.post('/:id/image', editors, validateParams(idParamSchema), uploadImage, productController.uploadImage);
router.delete('/:id/image', editors, validateParams(idParamSchema), productController.removeImage);

export default router;