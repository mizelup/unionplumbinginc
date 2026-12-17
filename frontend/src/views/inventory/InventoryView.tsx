import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { categoriesApi } from '../../api/categoriesApi';
import { productsApi } from '../../api/productsApi';
import { ApiError } from '../../api/httpClient';
import { useAuth } from '../../hooks/useAuth';
import { useDebounce } from '../../hooks/useDebounce';
import { useResource } from '../../hooks/useResource';
import type { Product, ProductPage, StockStatus } from '../../types/product';
import { ProductsTable } from './ProductsTable';
import { ProductFormModal, type SaveInfo } from './ProductFormModal';
import { ApproveReviewModal } from './ApproveReviewModal';

const PAGE_SIZE = 25;

export default function InventoryView() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const canEdit = isAdmin || user?.role === 'warehouse';
  const hasPrices = canEdit; // los encargados de camión no ven precios

  const [params] = useSearchParams();
  const categories = useResource(categoriesApi.list);

 const initialStock = params.get('stock');
  const [search, setSearch] = useState(params.get('q') ?? '');
  const debouncedSearch = useDebounce(search, 350);
  const [categoryId, setCategoryId] = useState(params.get('categoria') ?? '');
  const [stockStatus, setStockStatus] = useState<'' | StockStatus>(
    initialStock === 'low' || initialStock === 'out' || initialStock === 'normal' ? initialStock : '',
  );
  const [onlyReview, setOnlyReview] = useState(false);
  const [page, setPage] = useState(1);
    const qParam = params.get('q');
  useEffect(() => {
    if (qParam !== null) { setSearch(qParam); setPage(1); }
  }, [qParam]); 
  const [version, setVersion] = useState(0);

  const [data, setData] = useState<ProductPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [formFor, setFormFor] = useState<Product | 'new' | null>(null);
  const [approveFor, setApproveFor] = useState<Product | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    productsApi
      .list({
        q: debouncedSearch || undefined,
        categoryId: categoryId || undefined,
        stockStatus: stockStatus || undefined,
        priceStatus: onlyReview ? 'pending_review' : undefined,
        page,
        pageSize: PAGE_SIZE,
      })
      .then((r) => { if (!cancelled) setData(r); })
      .catch((e) => { if (!cancelled) setError(e instanceof ApiError ? e.message : 'Error inesperado'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [debouncedSearch, categoryId, stockStatus, onlyReview, page, version]);

  const reload = () => setVersion((v) => v + 1);

  const toggleExpanded = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const handleSaved = (info: SaveInfo) => {
    setFormFor(null);
    reload();
    if (info.imageError) {
      setNotice({ tone: 'error', text: 'El producto se guardó, pero no se pudo subir la imagen. Edítalo para reintentar.' });
    } else if (info.pendingReview) {
      setNotice({ tone: 'error', text: 'Costo mayor a $1,500: el producto quedó en revisión especial. Un administrador debe aprobar su precio.' });
    } else {
      setNotice({ tone: 'success', text: info.created ? 'Producto creado.' : 'Producto actualizado.' });
    }
  };

  const confirmArchive = async () => {
    if (!archiveTarget) return;
    setBusy(true);
    try {
      await productsApi.archive(archiveTarget.id);
      setNotice({ tone: 'success', text: 'Producto archivado.' });
      reload();
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof ApiError ? err.message : 'Error inesperado' });
    } finally {
      setBusy(false);
      setArchiveTarget(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Inventario"
        subtitle="Productos, existencias y precios"
        crumbs={[{ label: 'Inventario' }]}
        actions={canEdit && (
          <button className="btn btn--primary" onClick={() => setFormFor('new')}>
            <Plus size={16} /> Nuevo producto
          </button>
        )}
      />

      <section className="panel">
        {notice && <div className={`alert alert--${notice.tone === 'success' ? 'success' : 'error'}`}>{notice.text}</div>}
        {error && <div className="alert alert--error">{error}</div>}

        <div className="toolbar">
          <div className="toolbar__search">
            <Search size={16} />
            <input
              placeholder="Buscar por código o nombre"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>
          <select value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}>
            <option value="">Todas las categorías</option>
            {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select value={stockStatus} onChange={(e) => { setStockStatus(e.target.value as '' | StockStatus); setPage(1); }}>
            <option value="">Todo el stock</option>
            <option value="normal">Normal</option>
            <option value="low">Stock bajo</option>
            <option value="out">Agotado</option>
          </select>
          {hasPrices && (
            <label className="check">
              <input type="checkbox" checked={onlyReview} onChange={(e) => { setOnlyReview(e.target.checked); setPage(1); }} />
              Solo en revisión
            </label>
          )}
        </div>

        {loading && !data ? (
          <p className="center">Cargando...</p>
        ) : (
          <div style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }}>
            <ProductsTable
              items={data?.items ?? []}
              hasPrices={hasPrices}
              isAdmin={!!isAdmin}
              canEdit={!!canEdit}
              expanded={expanded}
              onToggle={toggleExpanded}
              onEdit={setFormFor}
              onApprove={setApproveFor}
              onArchive={setArchiveTarget}
            />
            {data && <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onChange={setPage} />}
          </div>
        )}
      </section>

      {formFor && (
        <ProductFormModal
          product={formFor === 'new' ? undefined : formFor}
          defaultCategoryId={categoryId || undefined}
          onClose={() => setFormFor(null)}
          onSaved={handleSaved}
        />
      )}

      {approveFor && (
        <ApproveReviewModal
          product={approveFor}
          onClose={() => setApproveFor(null)}
          onDone={() => { setApproveFor(null); setNotice({ tone: 'success', text: 'Precio aprobado.' }); reload(); }}
        />
      )}

      {archiveTarget && (
        <ConfirmDialog
          title="Archivar producto"
          message={`"${archiveTarget.name}" dejará de aparecer en el inventario. Su historial se conserva.`}
          confirmLabel="Archivar"
          danger
          busy={busy}
          onConfirm={confirmArchive}
          onCancel={() => setArchiveTarget(null)}
        />
      )}
    </>
  );
}