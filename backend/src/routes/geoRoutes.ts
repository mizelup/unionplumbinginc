import { Router } from 'express';
import { geoController } from '../controllers/geoController';
import { authenticate } from '../middlewares/authenticate';
import { geoLimiter, trafficTileLimiter } from '../middlewares/rateLimiters';
import { validateBody, validateQuery } from '../middlewares/validate';
import { geocodeQuerySchema, optimizeBodySchema, routeBodySchema } from '../validators/geoValidators';

const router = Router();

// Solo usuarios con sesión
router.use(authenticate);

router.get('/capabilities', geoController.capabilities);

// Los mosaicos del mapa llegan en ráfagas (decenas por vista): límite propio, más amplio
router.get('/traffic/:z/:x/:y', trafficTileLimiter, geoController.trafficTile);

// Búsquedas y rutas gastan cuota diaria de los servicios externos: límite más estricto
router.get('/geocode', geoLimiter, validateQuery(geocodeQuerySchema), geoController.geocode);
router.post('/optimize', geoLimiter, validateBody(optimizeBodySchema), geoController.optimize);
router.post('/route', geoLimiter, validateBody(routeBodySchema), geoController.route);

export default router;
