import { useEffect, useState, type FormEvent } from 'react';
import { ImageOff, Plus, X } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { productsApi } from '../../api/productsApi';
import { trucksApi } from '../../api/trucksApi';
import { ApiError } from '../../api/httpClient';
import { useDebounce } from '../../hooks/useDebounce';
import type { Product } from '../../types/product';

interface Line { product: Product; quantity: string }

interface Props {
  truckId: string;
  truckNumber: number;
  onClose: () => void;
  onDone: (units: number) => void;
}

export function LoadTruckModal({ truckId, truckNumber, onClose, onDone }: Props) {
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 300);
  const [results, setResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSearching(true);
    productsApi
      .list({ q: debounced || undefined, page: 1, pageSize: 8 })
      .then((r) => { if (!cancelled) setResults(r.items); })
      .catch(() => { if (!cancelled) setResults([]); })
      .finally(() => { if (!cancelled) setSearching(false); });
    return () => { cancelled = true; };
  }, [debounced]);

  const added = new Set(lines.map((l) => l.product.id));
  const add = (product: Product) => setLines((prev) => [...prev, { product, quantity: '1' }]);
  const setQty = (id: string, quantity: string) =>
    setLines((prev) => prev.map((l) => (l.product.id === id ? { ...l, quantity } : l)));
  const remove = (id: string) => setLines((prev) => prev.filter((l) => l.product.id !== id));

  const invalid = lines.some((l) => {
    const n = Number(l.quantity);
    return !Number.isInteger(n) || n < 1 || n > l.product.stock;
  });
  const totalUnits = lines.reduce((s, l) => s + (Number(l.quantity) || 0), 0);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!lines.length || invalid) return setErrors(['Revisa las cantidades: deben ser enteros y no superar el stock de bodega']);
    setErrors([]);
    setSubmitting(true);
    try {
      await trucksApi.load(
        truckId,
        lines.map((l) => ({ productId: l.product.id, quantity: Number(l.quantity) })),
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
      title={`Agregar materiales al camión ${truckNumber}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" form="load-form" className="btn btn--primary" disabled={submitting || !lines.length}>
            {submitting ? 'Cargando...' : `Cargar ${totalUnits || ''} unidad${totalUnits === 1 ? '' : 'es'}`}
          </button>
        </>
      }
    >
      <form id="load-form" onSubmit={onSubmit}>
        {errors.length > 0 && <div className="alert alert--error">{errors.map((m) => <p key={m}>{m}</p>)}</div>}

        <div className="picker">
          <div className="picker__col">
            <h4>Inventario en bodega</h4>
            <input
              className="qty-input" style={{ width: '100%' }} placeholder="Buscar por código o nombre"
              value={search} onChange={(e) => setSearch(e.target.value)}
            />
            {searching && <p className="cell-sub">Buscando...</p>}
            {!searching && results.length === 0 && <p className="cell-sub">Sin resultados.</p>}
            {results.map((p) => (
              <div key={p.id} className="picker__item">
                {p.image_url
                  ? <img className="thumb" src={p.image_url} alt="" />
                  : <span className="thumb thumb--empty"><ImageOff size={16} /></span>}
                <div>
                  <div className="cell-main">{p.name}</div>
                  <div className="cell-sub">{p.code} · en bodega: {p.stock}</div>
                </div>
                <button
                  type="button" className="icon-btn" aria-label="Agregar"
                  disabled={p.stock === 0 || added.has(p.id)} onClick={() => add(p)}
                >
                  <Plus size={15} />
                </button>
              </div>
            ))}
          </div>

          <div className="picker__col">
            <h4>A cargar ({lines.length})</h4>
            {lines.length === 0 && <p className="cell-sub">Agrega materiales desde la lista.</p>}
            {lines.map((l) => (
              <div key={l.product.id} className="picker__item">
                <div>
                  <div className="cell-main">{l.product.name}</div>
                  <div className="cell-sub">{l.product.code} · máx. {l.product.stock}</div>
                </div>
                <input
                  className="qty-input" type="number" min={1} max={l.product.stock} step={1}
                  value={l.quantity} onChange={(e) => setQty(l.product.id, e.target.value)}
                  aria-label={`Cantidad de ${l.product.name}`}
                />
                <button type="button" className="icon-btn" aria-label="Quitar" onClick={() => remove(l.product.id)}>
                  <X size={15} />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="field" style={{ marginTop: '1rem' }}>
          <label htmlFor="load-note">Nota (opcional)</label>
          <textarea id="load-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
        </div>
        <small style={{ color: 'var(--text-muted)' }}>Las unidades se descuentan automáticamente del inventario principal.</small>
      </form>
    </Modal>
  );
}