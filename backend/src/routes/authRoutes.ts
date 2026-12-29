import { Router } from 'express';
import { authController } from '../controllers/authController';
import { authenticate } from '../middlewares/authenticate';
import { validateBody } from '../middlewares/validate';
import { forgotPasswordLimiter, loginLimiter, passwordResetLimiter } from '../middlewares/rateLimiters';
import {
  createUserSchema, forgotPasswordSchema, loginSchema, resetPasswordSchema,
} from '../validators/authValidators';

const router = Router();

router.post('/login', loginLimiter, validateBody(loginSchema), authController.login);
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);
router.get('/me', authenticate, authController.me);
router.post('/forgot-password', forgotPasswordLimiter, validateBody(forgotPasswordSchema), authController.forgotPassword);
router.post('/reset-password', passwordResetLimiter, validateBody(resetPasswordSchema), authController.resetPassword);
router.get('/session', authController.session);

export default router;