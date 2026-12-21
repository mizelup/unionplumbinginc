import { useEffect, useState } from 'react';
import { ImageOff, Plus, Search, X } from 'lucide-react';
import { productsApi } from '../../api/productsApi';
import { useDebounce } from '../../hooks/useDebounce';
import type { Product } from '../../types/product';

export interface MaterialLine {
  productId: string;
  code: string;
  name: string;
  imageUrl: string | null;
  stock: number;
  quantity: string;
}

interface Props { lines: MaterialLine[]; onChange: (lines: MaterialLine[]) => void }

const STEP = 20;
const MAX = 100;

export function MaterialsPicker({ lines, onChange }: Props) {
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 300);
  const [limit, setLimit] = useState(STEP);
  const [results, setResults] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  // Carga el inventario al abrir; si hay texto, filtra por código o nombre
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    productsApi
      .list({ q: debounced || undefined, page: 1, pageSize: limit })
      .then((r) => { if (!cancelled) { setResults(r.items); setTotal(r.total); } })
      .catch(() => { if (!cancelled) { setResults([]); setTotal(0); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [debounced, limit]);

  const added = new Set(lines.map((l) => l.productId));
  const available = results.filter((p) => !added.has(p.id));
  const canMore = results.length < total && limit < MAX;

  const add = (p: Product) =>
    onChange([...lines, { productId: p.id, code: p.code, name: p.name, imageUrl: p.image_url, stock: p.stock, quantity: '1' }]);
  const setQty = (id: string, quantity: string) =>
    onChange(lines.map((l) => (l.productId === id ? { ...l, quantity } : l)));
  const remove = (id: string) => onChange(lines.filter((l) => l.productId !== id));

  return (
    <div className="picker">
      <div className="picker__col">
        <h4>Inventario {total > 0 && <span className="cell-sub">({total})</span>}</h4>
        <div className="search-box">
          <Search size={16} />
          <input
            className="search-box__input" placeholder="Buscar por código o nombre" value={search}
            onChange={(e) => { setSearch(e.target.value); setLimit(STEP); }}
          />
        </div>

        <div className="pick-scroll">
          {available.map((p) => (
            <div key={p.id} className="picker__item">
              {p.image_url ? <img className="thumb" src={p.image_url} alt="" loading="lazy" /> : <span className="thumb thumb--empty"><ImageOff size={16} /></span>}
              <div>
                <div className="cell-main">{p.name}</div>
                <div className="cell-sub">{p.code} · en bodega: {p.stock}</div>
              </div>
              <button type="button" className="icon-btn" aria-label={`Agregar ${p.name}`} onClick={() => add(p)}><Plus size={15} /></button>
            </div>
          ))}
          {!loading && available.length === 0 && (
            <p className="cell-sub">{results.length ? 'Ya agregaste todos los resultados.' : 'Sin resultados.'}</p>
          )}
          {loading && <p className="cell-sub">Cargando...</p>}
        </div>

        {canMore && (
          <button type="button" className="btn btn--ghost picker__more" disabled={loading} onClick={() => setLimit((l) => Math.min(l + STEP, MAX))}>
            Ver más
          </button>
        )}
        {!canMore && results.length < total && <p className="cell-sub">Hay más productos: afina la búsqueda.</p>}
      </div>

      <div className="picker__col">
        <h4>Materiales de la orden ({lines.length})</h4>
        {lines.length === 0 && <p className="cell-sub">Aún no hay materiales.</p>}
        {lines.map((l) => (
          <div key={l.productId} className="picker__item">
            <div>
              <div className="cell-main">{l.name}</div>
              <div className="cell-sub">{l.code}</div>
            </div>
            <input
              className="qty-input" type="number" min={1} step={1} value={l.quantity}
              onChange={(e) => setQty(l.productId, e.target.value)} aria-label={`Cantidad de ${l.name}`}
            />
            <button type="button" className="icon-btn" aria-label="Quitar" onClick={() => remove(l.productId)}><X size={15} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}