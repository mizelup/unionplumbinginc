import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { groupsApi } from '../../api/groupsApi';
import { ApiError } from '../../api/httpClient';
import type { Employee } from '../../types/employee';
import type { WorkGroup } from '../../types/group';
import { GroupFormModal } from './GroupFormModal';

interface Props {
  groups: WorkGroup[];
  employees: Employee[];
  onChanged: () => void;
}

export function GroupsTab({ groups, employees, onChanged }: Props) {
  const [formFor, setFormFor] = useState<WorkGroup | 'new' | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<WorkGroup | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');

  const confirmArchive = async () => {
    if (!archiveTarget) return;
    setBusy(true);
    setActionError('');
    try {
      await groupsApi.remove(archiveTarget.id);
      setNotice('Grupo archivado.');
      onChanged();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Error inesperado');
    } finally {
      setBusy(false);
      setArchiveTarget(null);
    }
  };

  return (
    <section className="panel">
      {notice && <div className="alert alert--success">{notice}</div>}
      {actionError && <div className="alert alert--error">{actionError}</div>}

      <div className="toolbar">
        <button className="btn btn--primary toolbar__spacer" onClick={() => setFormFor('new')}>
          <Plus size={16} /> Nuevo grupo
        </button>
      </div>

      {groups.length === 0 ? (
        <p className="empty">Aún no hay grupos de trabajo.</p>
      ) : (
        <div className="group-grid">
          {groups.map((g) => (
            <article key={g.id} className="group-card">
              <div className="group-card__head">
                <div>
                  <h3>{g.name}</h3>
                  <span className="cell-sub">
                    Encargado: {g.leader_name ?? 'Sin asignar'} · {g.members.length} integrante{g.members.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="row-actions">
                  <button className="icon-btn" title="Editar" aria-label="Editar" onClick={() => setFormFor(g)}>
                    <Pencil size={15} />
                  </button>
                  <button className="icon-btn" title="Archivar" aria-label="Archivar" onClick={() => setArchiveTarget(g)}>
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
              <ul className="member-list">
                {g.members.map((m) => (
                  <li key={m.id}>
                    <span className="avatar avatar--sm">{m.name.charAt(0)}</span>
                    {m.name}
                    {m.id === g.leader_id && <Badge tone="info">Encargado</Badge>}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      )}

      {formFor && (
        <GroupFormModal
          group={formFor === 'new' ? undefined : formFor}
          employees={employees}
          onClose={() => setFormFor(null)}
          onSaved={() => {
            setNotice(formFor === 'new' ? 'Grupo creado.' : 'Grupo actualizado.');
            setFormFor(null);
            onChanged();
          }}
        />
      )}

      {archiveTarget && (
        <ConfirmDialog
          title="Archivar grupo"
          message={`El grupo "${archiveTarget.name}" dejará de estar disponible para nuevas asignaciones.`}
          confirmLabel="Archivar"
          danger
          busy={busy}
          onConfirm={confirmArchive}
          onCancel={() => setArchiveTarget(null)}
        />
      )}
    </section>
  );
}