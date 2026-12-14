import { useState, type FormEvent } from 'react';
import { Modal } from '../../components/ui/Modal';
import { employeesApi } from '../../api/employeesApi';
import { trucksApi } from '../../api/trucksApi';
import { ApiError } from '../../api/httpClient';
import { useResource } from '../../hooks/useResource';
import { specialtyLabels, specialtyList } from '../../config/specialties';
import { roleLabels } from '../../config/roles';
import type { Employee, Specialty } from '../../types/employee';
import type { Role } from '../../types/auth';

interface Props {
  employee?: Employee;
  onClose: () => void;
  onSaved: (employee: Employee, created: boolean) => void;
}

const toggle = <T,>(list: T[], value: T) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

export function EmployeeFormModal({ employee, onClose, onSaved }: Props) {
  const trucks = useResource(trucksApi.list);

  const [name, setName] = useState(employee?.name ?? '');
  const [email, setEmail] = useState(employee?.email ?? '');
  const [phone, setPhone] = useState(employee?.phone ?? '');
  const [role, setRole] = useState<Role>(employee?.role ?? 'truck_owner');
  const [specialties, setSpecialties] = useState<Specialty[]>(employee?.specialties ?? []);
  const [truckIds, setTruckIds] = useState<string[]>(employee?.trucks.map((t) => t.id) ?? []);
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const isTruckOwner = role === 'truck_owner';
  const allSelected = specialties.length === specialtyList.length;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors([]);
    setSubmitting(true);
    const payload = {
      name,
      email,
      phone: phone.trim() || undefined,
      role,
      specialties: isTruckOwner ? specialties : [],
      truckIds: isTruckOwner ? truckIds : [],
    };
    try {
      const saved = employee
        ? await employeesApi.update(employee.id, payload)
        : await employeesApi.create(payload);
      onSaved(saved, !employee);
    } catch (err) {
      if (err instanceof ApiError) setErrors([err.message, ...Object.values(err.errors ?? {}).flat()]);
      else setErrors(['Error inesperado']);
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={employee ? 'Editar empleado' : 'Nuevo empleado'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" form="employee-form" className="btn btn--primary" disabled={submitting}>
            {submitting ? 'Guardando...' : employee ? 'Guardar cambios' : 'Crear empleado'}
          </button>
        </>
      }
    >
      <form id="employee-form" onSubmit={onSubmit}>
        {errors.length > 0 && (
          <div className="alert alert--error">
            {errors.map((m) => <p key={m}>{m}</p>)}
          </div>
        )}

        <div className="form-grid">
          <div className="field">
            <label htmlFor="emp-name">Nombre</label>
            <input id="emp-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="emp-email">Correo</label>
            <input id="emp-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="emp-phone">Teléfono</label>
            <input id="emp-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="emp-role">Rol</label>
            <select id="emp-role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {(Object.keys(roleLabels) as Role[]).map((r) => (
                <option key={r} value={r}>{roleLabels[r]}</option>
              ))}
            </select>
          </div>
        </div>

        {isTruckOwner && (
          <>
            <div className="field">
              <label>Especialidades</label>
              <div className="chip-group">
                <label className="chip">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={() => setSpecialties(allSelected ? [] : [...specialtyList])}
                  />
                  Todos
                </label>
                {specialtyList.map((s) => (
                  <label key={s} className="chip">
                    <input
                      type="checkbox"
                      checked={specialties.includes(s)}
                      onChange={() => setSpecialties((prev) => toggle(prev, s))}
                    />
                    {specialtyLabels[s]}
                  </label>
                ))}
              </div>
            </div>

            <div className="field">
              <label>Camiones a cargo</label>
              <div className="chip-group">
                {trucks.data?.map((t) => (
                  <label key={t.id} className="chip">
                    <input
                      type="checkbox"
                      checked={truckIds.includes(t.id)}
                      onChange={() => setTruckIds((prev) => toggle(prev, t.id))}
                    />
                    Camión {t.number}
                  </label>
                ))}
              </div>
              <small>Un camión puede tener más de un encargado.</small>
            </div>
          </>
        )}

        {!employee && (
          <small style={{ color: 'var(--text-muted)' }}>
            Se enviará un correo para que el empleado defina su propia contraseña.
          </small>
        )}
      </form>
    </Modal>
  );
}