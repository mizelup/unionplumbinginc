import { Router } from 'express';
import { profileController } from '../controllers/profileController';
import { authenticate } from '../middlewares/authenticate';
import { passwordChangeLimiter } from '../middlewares/rateLimiters';
import { validateBody } from '../middlewares/validate';
import { changePasswordSchema, updateProfileSchema } from '../validators/profileValidators';

const router = Router();

// Siempre opera sobre el usuario autenticado: no recibe ids, así nadie puede tocar el perfil de otro
router.use(authenticate);

router.get('/', profileController.get);
router.patch('/', validateBody(updateProfileSchema), profileController.update);
router.post('/password', passwordChangeLimiter, validateBody(changePasswordSchema), profileController.changePassword);
router.post('/sessions/revoke-others', profileController.revokeOtherSessions);

export default router;
