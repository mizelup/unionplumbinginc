import { Router } from 'express';
import authRoutes from './authRoutes';
import healthyRoutes from './healthyRoutes';
import employeeRoutes from './employeeRoutes';
import groupRoutes from './groupRoutes';
import truckRoutes from './truckRoutes';

const router = Router();

router.use('/health', healthyRoutes);
router.use('/auth', authRoutes);
router.use('/employees', employeeRoutes);
router.use('/groups', groupRoutes);
router.use('/trucks', truckRoutes);

export default router;