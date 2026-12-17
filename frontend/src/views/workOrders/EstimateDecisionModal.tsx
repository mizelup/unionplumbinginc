import { useState, type FormEvent } from 'react';
import { groupsApi } from '../../api/groupsApi';
import { workOrdersApi } from '../../api/workOrdersApi';
import { ApiError } from '../../api/httpClient';
import { useResource } from '../../hooks/useResource';
import { todayISO } from '../../utils/format';
import type { WorkOrderDetail } from '../../types/workOrder';
import { ModalShell } from './ModalShell';
import { GroupSelect } from './GroupSelect';

interface Props {
  order: WorkOrderDetail;
  choice: 'accepted' | 'rejected';
  onClose: () => void;
  onDone: (notice: string, followUpId: string | null) => void;
}

export function EstimateDecisionModal({ order, choice, onClose, onDone }: Props) {
  const accepted = choice === 'accepted';
  const groups = useResource(groupsApi.list);
  const [date, setDate] = useState(todayISO());
  const [groupId, setGroupId] = useState(order.group_id ?? '');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors([]);
    setBusy(true);
    try {
      const res = await workOrdersApi.decide(order.id, {
        decision: choice,
        scheduledDate: accepted ? date : undefined,
        groupId: accepted ? (groupId || null) : undefined,
        note: note.trim() || undefined,
      });
      onDone(
        accepted ? 'El cliente aceptó. Se creó la orden de reparación.' : 'Estimado marcado como rechazado.',
        res.followUpId,
      );
    } catch (err) {
      setErrors(err instanceof ApiError ? [err.message, ...Object.values(err.errors ?? {}).flat()] : ['Error inesperado']);
      setBusy(false);
    }
  };

  return (
    <ModalShell title={accepted ? 'El cliente aceptó el estimado' : 'El cliente rechazó el estimado'} onClose={busy ? () => undefined : onClose}>
      <form onSubmit={submit}>
        {errors.length > 0 && <div className="alert alert--error">{errors.map((m) => <p key={m}>{m}</p>)}</div>}

        {accepted ? (
          <>
            <p className="cell-sub" style={{ marginTop: 0 }}>
              Se creará una orden de reparación con los mismos datos y materiales del estimado.
            </p>
            <div className="form-grid">
              <div className="field">
                <label>Fecha de la reparación</label>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
              </div>
              <div className="field">
                <label>Grupo de trabajo</label>
                <GroupSelect
                  groups={groups.data} value={groupId} onChange={setGroupId}
                  serviceType={order.service_type} plumbingType={order.plumbing_type}
                  emptyLabel="Sin asignar (pendiente de agendar)"
                />
              </div>
            </div>
          </>
        ) : (
          <p className="cell-sub" style={{ marginTop: 0 }}>
            El estimado quedará marcado como "Rechazada". Si fue un error, podrás reconsiderarlo.
          </p>
        )}

        <div className="field">
          <label>Nota (opcional)</label>
          <textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>

        <div className="form-actions">
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>Cancelar</button>
          <button className="btn btn--primary" disabled={busy}>
            {busy ? 'Guardando...' : accepted ? 'Crear orden de reparación' : 'Registrar rechazo'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}