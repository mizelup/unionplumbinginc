import { useState, type FormEvent } from 'react';
import { Modal } from '../../components/ui/Modal';
import { groupsApi } from '../../api/groupsApi';
import { ApiError } from '../../api/httpClient';
import type { Employee } from '../../types/employee';
import type { WorkGroup } from '../../types/group';

interface Props {
  group?: WorkGroup;
  employees: Employee[];
  onClose: () => void;
  onSaved: () => void;
}

export function GroupFormModal({ group, employees, onClose, onSaved }: Props) {
  const active = employees.filter((e) => e.is_active);
  const activeIds = new Set(active.map((e) => e.id));

  const [name, setName] = useState(group?.name ?? '');
  const [leaderId, setLeaderId] = useState(group?.leader_id && activeIds.has(group.leader_id) ? group.leader_id : '');
  const [memberIds, setMemberIds] = useState<string[]>(
    group?.members.map((m) => m.id).filter((id) => activeIds.has(id)) ?? [],
  );
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const toggleMember = (id: string) =>
    setMemberIds((prev) => (prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]));

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors([]);
    setSubmitting(true);
    const payload = { name, leaderId, memberIds };
    try {
      if (group) await groupsApi.update(group.id, payload);
      else await groupsApi.create(payload);
      onSaved();
    } catch (err) {
      if (err instanceof ApiError) setErrors([err.message, ...Object.values(err.errors ?? {}).flat()]);
      else setErrors(['Error inesperado']);
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={group ? 'Editar grupo' : 'Nuevo grupo'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" form="group-form" className="btn btn--primary" disabled={submitting}>
            {submitting ? 'Guardando...' : 'Guardar'}
          </button>
        </>
      }
    >
      <form id="group-form" onSubmit={onSubmit}>
        {errors.length > 0 && <div className="alert alert--error">{errors.map((m) => <p key={m}>{m}</p>)}</div>}

        <div className="form-grid">
          <div className="field">
            <label htmlFor="grp-name">Nombre del grupo</label>
            <input id="grp-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="grp-leader">Encargado</label>
            <select id="grp-leader" value={leaderId} onChange={(e) => setLeaderId(e.target.value)} required>
              <option value="" disabled>Selecciona...</option>
              {active.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
        </div>

        <div className="field">
          <label>Integrantes</label>
          <div className="checklist">
            {active.map((u) => (
              <label key={u.id}>
                <input
                  type="checkbox"
                  checked={memberIds.includes(u.id) || u.id === leaderId}
                  disabled={u.id === leaderId}
                  onChange={() => toggleMember(u.id)}
                />
                {u.name}
              </label>
            ))}
          </div>
          <small>El encargado se incluye automáticamente.</small>
        </div>
      </form>
    </Modal>
  );
}