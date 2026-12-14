import { useState, type FormEvent } from 'react';
import { Modal } from '../../components/ui/Modal';
import { groupsApi } from '../../api/groupsApi';
import { ApiError } from '../../api/httpClient';
import type { Employee } from '../../types/employee';
import type { WorkGroup } from '../../types/group';

interface Props {
  employee: Employee;
  groups: WorkGroup[];
  employees: Employee[];
  onClose: () => void;
  onDone: () => void;
}

export function AssignGroupModal({ employee, groups, employees, onClose, onDone }: Props) {
  const available = groups.filter((g) => !g.members.some((m) => m.id === employee.id));
  const activeEmployees = employees.filter((e) => e.is_active);

  const [mode, setMode] = useState<'existing' | 'new'>(available.length ? 'existing' : 'new');
  const [groupId, setGroupId] = useState(available[0]?.id ?? '');
  const [name, setName] = useState('');
  const [leaderId, setLeaderId] = useState(employee.id);
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors([]);
    setSubmitting(true);
    try {
      if (mode === 'existing') await groupsApi.addMember(groupId, employee.id);
      else await groupsApi.create({ name, leaderId, memberIds: [employee.id] });
      onDone();
    } catch (err) {
      if (err instanceof ApiError) setErrors([err.message, ...Object.values(err.errors ?? {}).flat()]);
      else setErrors(['Error inesperado']);
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={`Asignar grupo a ${employee.name}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>Omitir</button>
          <button type="submit" form="assign-form" className="btn btn--primary" disabled={submitting}>
            {submitting ? 'Guardando...' : 'Asignar'}
          </button>
        </>
      }
    >
      <div className="segmented">
        <button type="button" className={mode === 'existing' ? 'active' : ''} onClick={() => setMode('existing')} disabled={!available.length}>
          Grupo existente
        </button>
        <button type="button" className={mode === 'new' ? 'active' : ''} onClick={() => setMode('new')}>
          Nuevo grupo
        </button>
      </div>

      <form id="assign-form" onSubmit={onSubmit}>
        {errors.length > 0 && <div className="alert alert--error">{errors.map((m) => <p key={m}>{m}</p>)}</div>}

        {mode === 'existing' ? (
          <div className="field">
            <label htmlFor="ag-group">Grupo</label>
            <select id="ag-group" value={groupId} onChange={(e) => setGroupId(e.target.value)} required>
              {available.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
        ) : (
          <>
            <div className="field">
              <label htmlFor="ag-name">Nombre del grupo</label>
              <input id="ag-name" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="ag-leader">Encargado del grupo</label>
              <select id="ag-leader" value={leaderId} onChange={(e) => setLeaderId(e.target.value)} required>
                {activeEmployees.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
          </>
        )}
      </form>
    </Modal>
  );
}