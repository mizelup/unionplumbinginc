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

// Módulos ya construidos. Los demás muestran "en construcción".
const implemented: Record<string, ReactElement> = {
  '/empleados': <EmployeesView />,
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