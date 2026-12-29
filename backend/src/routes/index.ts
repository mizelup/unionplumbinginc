import { Router } from 'express';
import authRoutes from './authRoutes';
import healthyRoutes from './healthyRoutes';
import employeeRoutes from './employeeRoutes';
import groupRoutes from './groupRoutes';
import truckRoutes from './truckRoutes';
import categoryRoutes from './categoryRoutes';
import productRoutes from './productRoutes';
import customerRoutes from './customerRoutes';
import dashboardRoutes from './dashboardRoutes';
import workOrderRoutes from './workOrderRoutes';
import invoiceRoutes from './invoiceRoutes';
import profileRoutes from './profileRoutes';
import geoRoutes from './geoRoutes';
import machineRoutes from './machineRoutes';
import trackingRoutes from './trackingRoutes';

const router = Router();

router.use('/health', healthyRoutes);
router.use('/auth', authRoutes);
router.use('/employees', employeeRoutes);
router.use('/groups', groupRoutes);
router.use('/trucks', truckRoutes);
router.use('/categories', categoryRoutes);
router.use('/products', productRoutes);
router.use('/customers', customerRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/work-orders', workOrderRoutes);
router.use('/invoices', invoiceRoutes);
router.use('/profile', profileRoutes);
router.use('/geo', geoRoutes);
router.use('/machines', machineRoutes);
router.use('/tracking', trackingRoutes);

export default router;