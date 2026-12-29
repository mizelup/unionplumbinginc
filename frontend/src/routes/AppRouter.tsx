import type { ReactElement } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';
import AuthLayout from '../layouts/AuthLayout';
import AppLayout from '../layouts/AppLayout';
import LoginView from '../views/auth/LoginView';
import ForgotPasswordView from '../views/auth/ForgotPasswordView';
import ResetPasswordView from '../views/auth/ResetPasswordView';
import DashboardView from '../views/dashboard/DashboardView';
import EmployeesView from '../views/employees/EmployeesView';
import ComingSoonView from '../views/shared/ComingSoonView';
import { navItems } from '../config/navigation';
import InventoryView from '../views/inventory/InventoryView';
import CategoriesView from '../views/categories/CategoriesView';
import CustomersView from '../views/customers/CustomersView';
import WarehouseView from '../views/warehouse/WarehouseView';
import TruckDetailView from '../views/warehouse/TruckDetailView';
import SupplyRequestsView from '../views/request/SupplyRequestsView';
import WorkOrdersView from '../views/workOrders/WorkOrdersView';
import WorkOrderFormView from '../views/workOrders/WorkOrderFormView';
import WorkOrderDetailView from '../views/workOrders/WorkOrderDetailView';
import CalendarView from '../views/calendar/CalendarView';
import InvoicesView from '../views/invoices/InvoicesView';
import MyInvoicesView from '../views/invoices/MyInvoicesView';
import ProfileView from '../views/profile/ProfileView';
import TrackingView from '../views/tracking/TrackingView';


// Las claves deben coincidir exactamente con el `path` definido en `navItems`
const implemented: Record<string, ReactElement> = {
  '/empleados': <EmployeesView />,
  '/inventario': <InventoryView />,
  '/categorias': <CategoriesView />,  
  '/customers': <CustomersView />, 
  '/bodega': <WarehouseView />,    
  '/solicitudes': <SupplyRequestsView />,
  '/work-orders': <WorkOrdersView />,
  '/calendario': <CalendarView />,
  '/facturas': <InvoicesView />,
  '/mis-facturas': <MyInvoicesView />,
  '/perfil': <ProfileView />,
  '/rastreo': <TrackingView />,
};

export default function AppRouter() {
  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginView />} />
        <Route path="/forgot-password" element={<ForgotPasswordView />} />
        <Route path="/reset-password" element={<ResetPasswordView />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<DashboardView />} />
          
          {/* Sub-ruta dinámica de bodega protegida para todos los roles */}
          <Route path="/bodega/camiones/:id" element={<TruckDetailView />} />
            <Route element={<ProtectedRoute allowedRoles={['admin', 'warehouse']} />}>
            <Route path="/work-orders/nueva" element={<WorkOrderFormView />} />
            <Route path="/work-orders/:id/editar" element={<WorkOrderFormView />} />
          </Route>
          <Route path="/work-orders/:id" element={<WorkOrderDetailView />} />

          {navItems
            .filter((item) => item.path !== '/')
            .map((item) => (
              <Route key={item.path} element={<ProtectedRoute allowedRoles={item.roles} />}>
                <Route
                  path={item.path}
                  element={implemented[item.path] ?? <ComingSoonView title={item.label} />}
                />
              </Route>
            ))}
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}