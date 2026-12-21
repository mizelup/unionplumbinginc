import { useState, type FormEvent } from 'react';
import { Paperclip, X } from 'lucide-react';
import { Segmented } from '../../components/ui/Segmented';
import { workOrdersApi } from '../../api/workOrdersApi';
import { ApiError } from '../../api/httpClient';
import { checkFiles, MAX_FILES } from '../../utils/files';
import type { WorkOrderDetail } from '../../types/workOrder';
import { ModalShell } from './ModalShell';

interface Props {
  order: WorkOrderDetail;
  onClose: () => void;
  onDone: (notice: string) => void;
}

export function FinishModal({ order, onClose, onDone }: Props) {
  const existingAfter = order.files.filter((f) => f.phase === 'after').length;
  const [entry, setEntry] = useState(order.start_time ?? '');
  const [exit, setExit] = useState('');
  const [mode, setMode] = useState<'amount' | 'pending'>('amount');
  const [price, setPrice] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const pick = (list: FileList | null) => {
    if (!list) return;
    const { accepted, problems } = checkFiles(list, existingAfter + files.length);
    setFiles((p) => [...p, ...accepted]);
    setErrors(problems);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors([]);

    let amount: number | undefined;
    if (mode === 'amount') {
      amount = Number(price);
      if (price.trim() === '' || !Number.isFinite(amount) || amount < 0) return setErrors(['Indica un precio válido']);
    }

    setBusy(true);
    try {
      await workOrdersApi.finish(order.id, { entryTime: entry, exitTime: exit, priceMode: mode, price: amount });
    } catch (err) {
      setErrors(err instanceof ApiError ? [err.message, ...Object.values(err.errors ?? {}).flat()] : ['Error inesperado']);
      setBusy(false);
      return;
    }

    // La orden ya quedó finalizada: las fotos se suben una por una y se reportan las que fallen
    const failed: string[] = [];
    for (const file of files) {
      try { await workOrdersApi.uploadAfterFile(order.id, file); } catch { failed.push(file.name); }
    }
    onDone(
      failed.length
        ? `Orden finalizada, pero no se pudieron subir: ${failed.join(', ')}. Agrégalas en "Fotos del después".`
        : 'Orden finalizada.',
    );
  };

  return (
    <ModalShell title="Finalizar orden" onClose={busy ? () => undefined : onClose}>
      <form onSubmit={submit}>
        {errors.length > 0 && <div className="alert alert--error">{errors.map((m) => <p key={m}>{m}</p>)}</div>}

        <div className="form-grid">
          <div className="field">
            <label>Hora de entrada</label>
            <input type="time" value={entry} onChange={(e) => setEntry(e.target.value)} required />
          </div>
          <div className="field">
            <label>Hora de salida</label>
            <input type="time" value={exit} onChange={(e) => setExit(e.target.value)} required />
          </div>
        </div>

        <div className="field">
          <label>Precio del trabajo</label>
          <Segmented
            options={[{ value: 'amount', label: 'Con precio' }, { value: 'pending', label: 'Precio pendiente' }]}
            value={mode} onChange={setMode}
          />
        </div>
        {mode === 'amount' && (
          <div className="field">
            <label>Monto (USD)</label>
            <input type="number" min={0} step="0.01" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} required />
          </div>
        )}
       {order.order_kind === 'estimate' && (
          <p className="cell-sub">
            Es un estimado: su precio no cuenta en las ganancias y, al finalizar, quedará esperando la respuesta del cliente.
          </p>
        )}

        <div className="field">
          <label>Fotos del después ({existingAfter + files.length}/{MAX_FILES})</label>
          {files.map((f, i) => (
            <div key={`${f.name}-${i}`} className="picker__item">
              <span className="cell-main" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
              <button type="button" className="icon-btn" aria-label="Quitar" onClick={() => setFiles((p) => p.filter((_, idx) => idx !== i))}>
                <X size={15} />
              </button>
            </div>
          ))}
          <label className="btn btn--outline" style={{ marginTop: '0.5rem', width: 'fit-content' }}>
            <Paperclip size={16} /> Agregar fotos
            <input
              type="file" multiple hidden accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm"
              onChange={(e) => { pick(e.target.files); e.target.value = ''; }}
            />
          </label>
        </div>

        <div className="form-actions">
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>Cancelar</button>
          <button className="btn btn--primary" disabled={busy}>{busy ? 'Finalizando...' : 'Finalizar orden'}</button>
        </div>
      </form>
    </ModalShell>
  );
}