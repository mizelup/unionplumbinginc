import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Send, UserCheck, Users, UserX } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { employeesApi } from '../../api/employeesApi';
import { ApiError } from '../../api/httpClient';
import { useAuth } from '../../hooks/useAuth';
import { roleLabels } from '../../config/roles';
import { specialtyLabels, specialtyList } from '../../config/specialties';
import type { Employee } from '../../types/employee';
import type { WorkGroup } from '../../types/group';
import type { Role } from '../../types/auth';
import { EmployeeFormModal } from './EmployeeFormModal';
import { AssignGroupModal } from './AssignGroupModal';

interface Props {
  employees: Employee[];
  groups: WorkGroup[];
  onChanged: () => void;
}

export function EmployeesTab({ employees, groups, onChanged }: Props) {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | Role>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('active');
  const [formFor, setFormFor] = useState<Employee | 'new' | null>(null);
  const [assignTo, setAssignTo] = useState<Employee | null>(null);
  const [toggleTarget, setToggleTarget] = useState<Employee | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter(
      (e) =>
        (roleFilter === 'all' || e.role === roleFilter) &&
        (statusFilter === 'all' || (statusFilter === 'active') === e.is_active) &&
        (!q || e.name.toLowerCase().includes(q) || e.email.toLowerCase().includes(q)),
    );
  }, [employees, search, roleFilter, statusFilter]);

  const handleSaved = (saved: Employee, created: boolean) => {
    setFormFor(null);
    onChanged();
    if (created) {
      setNotice(`Empleado creado. Se envió una invitación a ${saved.email}.`);
      setAssignTo(saved);
    } else {
      setNotice('Empleado actualizado.');
    }
  };

  const confirmToggle = async () => {
    if (!toggleTarget) return;
    setBusy(true);
    setActionError('');
    try {
      await employeesApi.setActive(toggleTarget.id, !toggleTarget.is_active);
      setNotice(toggleTarget.is_active ? 'Empleado desactivado.' : 'Empleado reactivado.');
      onChanged();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Error inesperado');
    } finally {
      setBusy(false);
      setToggleTarget(null);
    }
  };

  const resendInvite = async (e: Employee) => {
    setNotice('');
    setActionError('');
    try {
      await employeesApi.resendInvite(e.id);
      setNotice(`Invitación reenviada a ${e.email}.`);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Error inesperado');
    }
  };

  const specialtiesText = (e: Employee) =>
    e.specialties.length === specialtyList.length
      ? 'Todas'
      : e.specialties.map((s) => specialtyLabels[s]).join(', ');

  return (
    <section className="panel">
      {notice && <div className="alert alert--success">{notice}</div>}
      {actionError && <div className="alert alert--error">{actionError}</div>}

      <div className="toolbar">
        <div className="toolbar__search">
          <Search size={16} />
          <input placeholder="Buscar por nombre o correo" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as 'all' | Role)}>
          <option value="all">Todos los roles</option>
          {(Object.keys(roleLabels) as Role[]).map((r) => <option key={r} value={r}>{roleLabels[r]}</option>)}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}>
          <option value="active">Activos</option>
          <option value="inactive">Inactivos</option>
          <option value="all">Todos</option>
        </select>
        <button className="btn btn--primary toolbar__spacer" onClick={() => setFormFor('new')}>
          <Plus size={16} /> Nuevo empleado
        </button>
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Empleado</th>
              <th>Rol</th>
              <th>Camiones</th>
              <th>Especialidades</th>
              <th>Grupos</th>
              <th>Estado</th>
              <th className="th-actions">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td colSpan={7} className="empty">No hay empleados que coincidan.</td></tr>
            )}
            {filtered.map((e) => (
              <tr key={e.id}>
                <td>
                  <div className="cell-main">{e.name}</div>
                  <div className="cell-sub">{e.email}{e.phone ? ` · ${e.phone}` : ''}</div>
                </td>
                <td><Badge tone="info">{roleLabels[e.role]}</Badge></td>
                <td>{e.trucks.length ? e.trucks.map((t) => `#${t.number}`).join(', ') : '—'}</td>
                <td>{e.specialties.length ? specialtiesText(e) : '—'}</td>
                <td>{e.groups.length ? e.groups.map((g) => g.name).join(', ') : '—'}</td>
                <td>
                  <div className="stack">
                    <Badge tone={e.is_active ? 'success' : 'danger'}>{e.is_active ? 'Activo' : 'Inactivo'}</Badge>
                    {e.is_active && !e.last_login_at && <Badge tone="warning">Invitación pendiente</Badge>}
                  </div>
                </td>
                <td>
                  <div className="row-actions">
                    <button className="icon-btn" title="Editar" aria-label="Editar" onClick={() => setFormFor(e)}>
                      <Pencil size={15} />
                    </button>
                    {e.is_active && (
                      <button className="icon-btn" title="Asignar grupo" aria-label="Asignar grupo" onClick={() => setAssignTo(e)}>
                        <Users size={15} />
                      </button>
                    )}
                    {e.is_active && !e.last_login_at && (
                      <button className="icon-btn" title="Reenviar invitación" aria-label="Reenviar invitación" onClick={() => resendInvite(e)}>
                        <Send size={15} />
                      </button>
                    )}
                    {e.id !== user?.id && (
                      <button
                        className="icon-btn"
                        title={e.is_active ? 'Desactivar' : 'Reactivar'}
                        aria-label={e.is_active ? 'Desactivar' : 'Reactivar'}
                        onClick={() => setToggleTarget(e)}
                      >
                        {e.is_active ? <UserX size={15} /> : <UserCheck size={15} />}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {formFor && (
        <EmployeeFormModal
          employee={formFor === 'new' ? undefined : formFor}
          onClose={() => setFormFor(null)}
          onSaved={handleSaved}
        />
      )}

      {assignTo && (
        <AssignGroupModal
          employee={assignTo}
          groups={groups}
          employees={employees}
          onClose={() => setAssignTo(null)}
          onDone={() => { setAssignTo(null); setNotice('Grupo asignado.'); onChanged(); }}
        />
      )}

      {toggleTarget && (
        <ConfirmDialog
          title={toggleTarget.is_active ? 'Desactivar empleado' : 'Reactivar empleado'}
          message={
            toggleTarget.is_active
              ? `${toggleTarget.name} perderá el acceso al sistema y se cerrarán sus sesiones.`
              : `${toggleTarget.name} volverá a tener acceso al sistema.`
          }
          confirmLabel={toggleTarget.is_active ? 'Desactivar' : 'Reactivar'}
          danger={toggleTarget.is_active}
          busy={busy}
          onConfirm={confirmToggle}
          onCancel={() => setToggleTarget(null)}
        />
      )}
    </section>
  );
}