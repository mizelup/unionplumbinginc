import { useState, type FormEvent } from 'react';
import { Paperclip, Plus, X } from 'lucide-react';
import { Segmented } from '../../components/ui/Segmented';
import { workOrdersApi } from '../../api/workOrdersApi';
import { ApiError } from '../../api/httpClient';
import { checkFiles, MAX_FILES } from '../../utils/files';
import type { WorkOrderDetail } from '../../types/workOrder';
import '../../styles/machinery.css';
import { ModalShell } from './ModalShell';

interface Props {
  order: WorkOrderDetail;
  onClose: () => void;
  onDone: (notice: string) => void;
}

interface ExtRow { kind: 'material' | 'machine'; name: string; quantity: string; origin: string }
const emptyRow = (): ExtRow => ({ kind: 'material', name: '', quantity: '1', origin: '' });

export function FinishModal({ order, onClose, onDone }: Props) {
  const existingAfter = order.files.filter((f) => f.phase === 'after').length;
  const [entry, setEntry] = useState(order.start_time ?? '');
  const [exit, setExit] = useState('');
  const [mode, setMode] = useState<'amount' | 'pending'>('amount');
  const [price, setPrice] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [usedExternal, setUsedExternal] = useState(false);
  const [ext, setExt] = useState<ExtRow[]>([emptyRow()]);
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

    let externalItems: { kind: 'material' | 'machine'; name: string; quantity: number; origin: string }[] = [];
    if (usedExternal) {
      for (const r of ext) {
        const q = Number(r.quantity);
        if (r.name.trim().length < 2) return setErrors(['Indica qué material o maquinaria se usó']);
        if (!Number.isInteger(q) || q < 1) return setErrors(['La cantidad debe ser un entero mayor a 0']);
        if (r.origin.trim().length < 2) return setErrors(['Indica de dónde salió cada material o maquinaria (tienda o lugar)']);
      }
      externalItems = ext.map((r) => ({ kind: r.kind, name: r.name.trim(), quantity: Number(r.quantity), origin: r.origin.trim() }));
    }

    setBusy(true);
    try {
      await workOrdersApi.finish(order.id, { entryTime: entry, exitTime: exit, priceMode: mode, price: amount, externalItems });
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
          <label className="check">
            <input type="checkbox" checked={usedExternal} onChange={(e) => setUsedExternal(e.target.checked)} />
            Se usaron materiales o maquinaria que no están en el inventario
          </label>
        </div>
        {usedExternal && (
          <div className="external-box">
            {ext.map((r, i) => (
              <div key={i} className="external-row">
                <select value={r.kind} aria-label="Tipo" onChange={(e) => setExt((p) => p.map((x, k) => (k === i ? { ...x, kind: e.target.value as ExtRow['kind'] } : x)))}>
                  <option value="material">Material</option>
                  <option value="machine">Maquinaria</option>
                </select>
                <input
                  placeholder="¿Qué se usó?" value={r.name} maxLength={150}
                  onChange={(e) => setExt((p) => p.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))}
                />
                <input
                  type="number" min={1} step={1} value={r.quantity} aria-label="Cantidad"
                  onChange={(e) => setExt((p) => p.map((x, k) => (k === i ? { ...x, quantity: e.target.value } : x)))}
                />
                <input
                  placeholder="¿De dónde salió? (tienda o lugar)" value={r.origin} maxLength={200}
                  onChange={(e) => setExt((p) => p.map((x, k) => (k === i ? { ...x, origin: e.target.value } : x)))}
                />
                <button type="button" className="icon-btn" aria-label="Quitar" disabled={ext.length === 1} onClick={() => setExt((p) => p.filter((_, k) => k !== i))}>
                  <X size={15} />
                </button>
              </div>
            ))}
            {ext.length < 30 && (
              <button type="button" className="btn btn--ghost" onClick={() => setExt((p) => [...p, emptyRow()])}>
                <Plus size={15} /> Agregar otro
              </button>
            )}
          </div>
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