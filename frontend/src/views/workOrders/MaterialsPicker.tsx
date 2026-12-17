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

export function MaterialsPicker({ lines, onChange }: Props) {
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 300);
  const [results, setResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!debounced) { setResults([]); return; }
    let cancelled = false;
    setSearching(true);
    productsApi
      .list({ q: debounced, page: 1, pageSize: 8 })
      .then((r) => { if (!cancelled) setResults(r.items); })
      .catch(() => { if (!cancelled) setResults([]); })
      .finally(() => { if (!cancelled) setSearching(false); });
    return () => { cancelled = true; };
  }, [debounced]);

  const added = new Set(lines.map((l) => l.productId));
  const add = (p: Product) =>
    onChange([...lines, { productId: p.id, code: p.code, name: p.name, imageUrl: p.image_url, stock: p.stock, quantity: '1' }]);
  const setQty = (id: string, quantity: string) =>
    onChange(lines.map((l) => (l.productId === id ? { ...l, quantity } : l)));
  const remove = (id: string) => onChange(lines.filter((l) => l.productId !== id));

  return (
    <div className="picker">
      <div className="picker__col">
        <h4>Buscar en el inventario</h4>
        <div className="toolbar__search" style={{ maxWidth: '100%' }}>
          <Search size={16} />
          <input placeholder="Código o nombre" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {searching && <p className="cell-sub">Buscando...</p>}
        {results.filter((p) => !added.has(p.id)).map((p) => (
          <div key={p.id} className="picker__item">
            {p.image_url ? <img className="thumb" src={p.image_url} alt="" /> : <span className="thumb thumb--empty"><ImageOff size={16} /></span>}
            <div>
              <div className="cell-main">{p.name}</div>
              <div className="cell-sub">{p.code} · en bodega: {p.stock}</div>
            </div>
            <button type="button" className="icon-btn" aria-label="Agregar" onClick={() => add(p)}><Plus size={15} /></button>
          </div>
        ))}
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