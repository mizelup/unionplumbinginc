import { useCallback, useState, type FormEvent } from 'react';
import { Modal } from '../../components/ui/Modal';
import { trucksApi } from '../../api/trucksApi';
import { ApiError } from '../../api/httpClient';
import { useResource } from '../../hooks/useResource';

interface Props {
  truckId: string;
  truckNumber: number;
  onClose: () => void;
  onDone: (units: number) => void;
}

export function DeliveryModal({ truckId, truckNumber, onClose, onDone }: Props) {
  const fetcher = useCallback(() => trucksApi.items(truckId), [truckId]);
  const { data, loading, error } = useResource(fetcher);

  const [selected, setSelected] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const items = data ?? [];
  const allChecked = items.length > 0 && items.every((i) => i.product_id in selected);
  const chosen = items.filter((i) => i.product_id in selected);

  const toggle = (id: string, quantity: number) =>
    setSelected((prev) => {
      const next = { ...prev };
      if (id in next) delete next[id];
      else next[id] = String(quantity);
      return next;
    });

  const toggleAll = () =>
    setSelected(allChecked ? {} : Object.fromEntries(items.map((i) => [i.product_id, String(i.quantity)])));

  const invalid = chosen.some((i) => {
    const n = Number(selected[i.product_id]);
    return !Number.isInteger(n) || n < 1 || n > i.quantity;
  });
  const totalUnits = chosen.reduce((s, i) => s + (Number(selected[i.product_id]) || 0), 0);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!chosen.length || invalid) return setErrors(['Revisa las cantidades: no pueden superar lo que lleva el camión']);
    setErrors([]);
    setSubmitting(true);
    try {
      await trucksApi.deliver(
        truckId,
        chosen.map((i) => ({ productId: i.product_id, quantity: Number(selected[i.product_id]) })),
        note.trim() || undefined,
      );
      onDone(totalUnits);
    } catch (err) {
      if (err instanceof ApiError) setErrors([err.message, ...Object.values(err.errors ?? {}).flat()]);
      else setErrors(['Error inesperado']);
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={`Entrega · Camión ${truckNumber}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" form="delivery-form" className="btn btn--primary" disabled={submitting || !chosen.length}>
            {submitting ? 'Guardando...' : `Descargar ${totalUnits || ''} unidad${totalUnits === 1 ? '' : 'es'}`}
          </button>
        </>
      }
    >
      <form id="delivery-form" onSubmit={onSubmit}>
        {error && <div className="alert alert--error">{error}</div>}
        {errors.length > 0 && <div className="alert alert--error">{errors.map((m) => <p key={m}>{m}</p>)}</div>}
        {loading && <p className="center">Cargando...</p>}
        {data && items.length === 0 && <p className="empty">Este camión no lleva material.</p>}

        {items.length > 0 && (
          <>
            <label className="check" style={{ marginBottom: '0.75rem' }}>
              <input type="checkbox" checked={allChecked} onChange={toggleAll} />
              Seleccionar todo
            </label>
            <div className="checklist" style={{ maxHeight: 320 }}>
              {items.map((i) => {
                const on = i.product_id in selected;
                return (
                  <label key={i.product_id}>
                    <input type="checkbox" checked={on} onChange={() => toggle(i.product_id, i.quantity)} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span className="cell-main">{i.name}</span>
                      <span className="cell-sub"> · {i.code} · lleva {i.quantity}</span>
                    </span>
                    {on && (
                      <input
                        className="qty-input" type="number" min={1} max={i.quantity} step={1}
                        value={selected[i.product_id]}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setSelected((prev) => ({ ...prev, [i.product_id]: e.target.value }))}
                        aria-label={`Cantidad de ${i.name}`}
                      />
                    )}
                  </label>
                );
              })}
            </div>
            <div className="field" style={{ marginTop: '1rem' }}>
              <label htmlFor="del-note">Nota (opcional)</label>
              <textarea id="del-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
            </div>
          </>
        )}
      </form>
    </Modal>
  );
}