import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Tags, Trash2 } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { categoriesApi } from '../../api/categoriesApi';
import { ApiError } from '../../api/httpClient';
import { useResource } from '../../hooks/useResource';
import { useAuth } from '../../hooks/useAuth';
import type { Category } from '../../types/category';
import { CategoryFormModal } from './CategoryFormModal';
import { CategoryProductsModal } from './CategoryProductsModal';

export default function CategoriesView() {
  const { user } = useAuth();
  const canEdit = user?.role === 'admin' || user?.role === 'warehouse';
  const { data, loading, error, reload } = useResource(categoriesApi.list);

  const [search, setSearch] = useState('');
  const [formFor, setFormFor] = useState<Category | 'new' | null>(null);
  const [viewing, setViewing] = useState<Category | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data ?? []).filter((c) => !q || c.name.toLowerCase().includes(q));
  }, [data, search]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    setActionError('');
    try {
      await categoriesApi.remove(deleteTarget.id);
      setNotice('Categoría eliminada.');
      void reload();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Error inesperado');
    } finally {
      setBusy(false);
      setDeleteTarget(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Categorías"
        subtitle="Organiza tus productos por categoría"
        crumbs={[{ label: 'Categorías' }]}
      />

      <section className="panel">
        {notice && <div className="alert alert--success">{notice}</div>}
        {actionError && <div className="alert alert--error">{actionError}</div>}
        {error && <div className="alert alert--error">{error}</div>}

        <div className="toolbar">
          <div className="toolbar__search">
            <Search size={16} />
            <input placeholder="Buscar categoría" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {canEdit && (
            <button className="btn btn--primary toolbar__spacer" onClick={() => setFormFor('new')}>
              <Plus size={16} /> Nueva categoría
            </button>
          )}
        </div>

        {loading && !data && <p className="center">Cargando...</p>}
        {data && filtered.length === 0 && <p className="empty">No hay categorías que coincidan.</p>}

        <div className="category-grid">
          {filtered.map((c) => (
            <article key={c.id} className="category-card">
              <button className="category-card__main" onClick={() => setViewing(c)}>
                <span className="category-card__icon"><Tags size={20} /></span>
                <span>
                  <strong>{c.name}</strong>
                  <small>{c.product_count} producto{c.product_count === 1 ? '' : 's'}</small>
                </span>
              </button>
              {canEdit && (
                <div className="row-actions">
                  <button className="icon-btn" title="Editar" aria-label="Editar" onClick={() => setFormFor(c)}>
                    <Pencil size={15} />
                  </button>
                  <button className="icon-btn" title="Eliminar" aria-label="Eliminar" onClick={() => setDeleteTarget(c)}>
                    <Trash2 size={15} />
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      {formFor && (
        <CategoryFormModal
          category={formFor === 'new' ? undefined : formFor}
          onClose={() => setFormFor(null)}
          onSaved={() => {
            setNotice(formFor === 'new' ? 'Categoría creada.' : 'Categoría actualizada.');
            setFormFor(null);
            void reload();
          }}
        />
      )}

      {viewing && <CategoryProductsModal category={viewing} onClose={() => setViewing(null)} />}

      {deleteTarget && (
        <ConfirmDialog
          title="Eliminar categoría"
          message={`¿Eliminar "${deleteTarget.name}"? Solo es posible si no tiene productos.`}
          confirmLabel="Eliminar"
          danger
          busy={busy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </>
  );
}