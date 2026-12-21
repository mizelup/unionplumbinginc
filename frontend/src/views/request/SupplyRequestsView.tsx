import { useEffect, useMemo, useState } from 'react';
import { FileText, ImageOff, Search, ShoppingCart } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { productsApi } from '../../api/productsApi';
import { ApiError } from '../../api/httpClient';
import { useDebounce } from '../../hooks/useDebounce';
import { useResource } from '../../hooks/useResource';
import { stockLabels } from '../../config/stock';
import type { Product } from '../../types/product';
import { RequestReport } from './RequestReport';

// Trae todos los productos agotados y con stock bajo (de 100 en 100)
async function fetchAttention(): Promise<Product[]> {
  const load = async (status: 'low' | 'out') => {
    const all: Product[] = [];
    for (let page = 1; page <= 20; page++) {
      const r = await productsApi.list({ stockStatus: status, page, pageSize: 100 });
      all.push(...r.items);
      if (all.length >= r.total) break;
    }
    return all;
  };
  const [out, low] = await Promise.all([load('out'), load('low')]);
  return [...out, ...low];
}

function PickRow({ product, checked, onToggle }: { product: Product; checked: boolean; onToggle: () => void }) {
  const status = stockLabels[product.stock_status];
  return (
    <label className={`pick-row ${checked ? 'pick-row--on' : ''}`}>
      <input type="checkbox" checked={checked} onChange={onToggle} />
      {product.image_url
        ? <img className="thumb" src={product.image_url} alt="" loading="lazy" />
        : <span className="thumb thumb--empty"><ImageOff size={18} /></span>}
      <span className="pick-row__main">
        <span className="cell-main">{product.name}</span>
        <span className="cell-sub">{product.code} · {product.category_name}</span>
      </span>
      <span className="pick-row__stock">
        <strong>{product.stock}</strong>
        <span className="cell-sub">{product.min_stock === null ? 'Sin mínimo' : `Mín. ${product.min_stock}`}</span>
      </span>
      <Badge tone={status.tone}>{status.label}</Badge>
    </label>
  );
}

export default function SupplyRequestsView() {
  const attention = useResource(fetchAttention);
  const suggested = useMemo(() => attention.data ?? [], [attention.data]);
  const suggestedIds = useMemo(() => new Set(suggested.map((p) => p.id)), [suggested]);

  const [selected, setSelected] = useState<Map<string, Product>>(new Map());
  const [initialized, setInitialized] = useState(false);

  // Al cargar, todo lo que está bajo queda preseleccionado
  useEffect(() => {
    if (attention.data && !initialized) {
      setSelected(new Map(attention.data.map((p) => [p.id, p])));
      setInitialized(true);
    }
  }, [attention.data, initialized]);

  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 350);
  const [results, setResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [showReport, setShowReport] = useState(false);

  useEffect(() => {
    if (!debounced) { setResults([]); return; }
    let cancelled = false;
    setSearching(true);
    setSearchError('');
    productsApi
      .list({ q: debounced, page: 1, pageSize: 12 })
      .then((r) => { if (!cancelled) setResults(r.items); })
      .catch((e) => { if (!cancelled) setSearchError(e instanceof ApiError ? e.message : 'Error inesperado'); })
      .finally(() => { if (!cancelled) setSearching(false); });
    return () => { cancelled = true; };
  }, [debounced]);

  const toggle = (p: Product) =>
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(p.id)) next.delete(p.id);
      else next.set(p.id, p);
      return next;
    });

  const allSuggestedOn = suggested.length > 0 && suggested.every((p) => selected.has(p.id));
  const toggleAllSuggested = () =>
    setSelected((prev) => {
      const next = new Map(prev);
      for (const p of suggested) {
        if (allSuggestedOn) next.delete(p.id);
        else next.set(p.id, p);
      }
      return next;
    });

  const extras = [...selected.values()].filter((p) => !suggestedIds.has(p.id));
  const searchResults = results.filter((p) => !suggestedIds.has(p.id));
  const reportItems = [...suggested.filter((p) => selected.has(p.id)), ...extras];

  return (
    <>
      <PageHeader
        title="Solicitudes de materiales"
        subtitle="Selecciona qué reponer y genera el reporte para quien va a comprar"
        crumbs={[{ label: 'Solicitudes de materiales' }]}
        actions={
          <button className="btn btn--primary" disabled={reportItems.length === 0} onClick={() => setShowReport(true)}>
            <FileText size={16} /> Generar reporte ({reportItems.length})
          </button>
        }
      />

      {attention.error && <div className="alert alert--error" style={{ marginTop: '1rem' }}>{attention.error}</div>}

      <section className="panel">
        <div className="panel__head">
          <div>
            <h3 className="panel__title">Con stock bajo o agotados <Badge tone="warning">{suggested.length}</Badge></h3>
            <p className="panel__subtitle">Seleccionados por defecto. Desmarca los que no quieras incluir.</p>
          </div>
          {suggested.length > 0 && (
            <button className="btn btn--outline" onClick={toggleAllSuggested}>
              {allSuggestedOn ? 'Deseleccionar todos' : 'Seleccionar todos'}
            </button>
          )}
        </div>

        {attention.loading && !attention.data ? (
          <div className="skeleton" style={{ height: 180 }} />
        ) : suggested.length === 0 ? (
          <EmptyState icon={ShoppingCart} title="Nada por reponer" text="Ningún producto está bajo su mínimo. Aún puedes agregar materiales manualmente abajo." />
        ) : (
          <div className="pick-list">
            {suggested.map((p) => <PickRow key={p.id} product={p} checked={selected.has(p.id)} onToggle={() => toggle(p)} />)}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel__head">
          <div>
            <h3 className="panel__title">Agregar otros materiales <Badge tone="info">{extras.length}</Badge></h3>
            <p className="panel__subtitle">Busca productos que no tienen stock bajo y súmalos al reporte.</p>
          </div>
        </div>

        {extras.length > 0 && (
          <>
            <h4 className="pick-title">Agregados al reporte</h4>
            <div className="pick-list">
              {extras.map((p) => <PickRow key={p.id} product={p} checked onToggle={() => toggle(p)} />)}
            </div>
          </>
        )}

        <div className="toolbar" style={{ marginTop: extras.length ? '1.25rem' : 0 }}>
          <div className="toolbar__search">
            <Search size={16} />
            <input placeholder="Buscar por código o nombre" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>

        {searchError && <div className="alert alert--error">{searchError}</div>}
        {searching && <p className="cell-sub">Buscando...</p>}
        {debounced && !searching && searchResults.length === 0 && <p className="cell-sub">Sin resultados adicionales.</p>}
        {searchResults.length > 0 && (
          <div className="pick-list">
            {searchResults.map((p) => <PickRow key={p.id} product={p} checked={selected.has(p.id)} onToggle={() => toggle(p)} />)}
          </div>
        )}
      </section>

      {showReport && <RequestReport items={reportItems} onClose={() => setShowReport(false)} />}
    </>
  );
}