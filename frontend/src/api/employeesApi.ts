import { http } from './httpClient';
import type { Employee, EmployeeInput } from '../types/employee';

export const employeesApi = {
  list: () => http.get<{ employees: Employee[] }>('/employees').then((r) => r.employees),
  create: (data: EmployeeInput) => http.post<{ employee: Employee }>('/employees', data).then((r) => r.employee),
  update: (id: string, data: EmployeeInput) =>
    http.put<{ employee: Employee }>(`/employees/${id}`, data).then((r) => r.employee),
  setActive: (id: string, isActive: boolean) =>
    http.patch<{ employee: Employee }>(`/employees/${id}/status`, { isActive }).then((r) => r.employee),
  resendInvite: (id: string) => http.post<{ message: string }>(`/employees/${id}/resend-invite`),
};