import { useState, type FormEvent } from 'react';
import { workOrdersApi } from '../../api/workOrdersApi';
import { ApiError } from '../../api/httpClient';
import { todayISO } from '../../utils/format';
import type { WorkOrderDetail } from '../../types/workOrder';
import { ModalShell } from './ModalShell';

interface Props {
  order: WorkOrderDetail;
  onClose: () => void;
  onDone: (notice: string) => void;
}

export function ReopenModal({ order, onClose, onDone }: Props) {
  const [reason, setReason] = useState('');
  const [date, setDate] = useState(todayISO());
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors([]);
    setBusy(true);
    try {
      await workOrdersApi.reopen(order.id, { reason: reason.trim(), scheduledDate: date });
      onDone('Orden reabierta. Quedó pendiente en la nueva fecha.');
    } catch (err) {
      setErrors(err instanceof ApiError ? [err.message, ...Object.values(err.errors ?? {}).flat()] : ['Error inesperado']);
      setBusy(false);
    }
  };

  return (
    <ModalShell title="Reabrir orden" onClose={busy ? () => undefined : onClose}>
      <form onSubmit={submit}>
        {errors.length > 0 && <div className="alert alert--error">{errors.map((m) => <p key={m}>{m}</p>)}</div>}
        <p className="cell-sub" style={{ marginTop: 0 }}>
          La orden vuelve a "Pendiente". Los datos del cierre anterior quedan guardados en el historial.
        </p>
        <div className="field">
          <label>Motivo</label>
          <textarea rows={3} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} required />
        </div>
        <div className="field" style={{ maxWidth: 240 }}>
          <label>Nueva fecha</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>Cancelar</button>
          <button className="btn btn--primary" disabled={busy}>{busy ? 'Reabriendo...' : 'Reabrir orden'}</button>
        </div>
      </form>
    </ModalShell>
  );
}