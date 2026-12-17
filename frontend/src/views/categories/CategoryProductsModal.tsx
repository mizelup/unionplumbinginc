import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Modal } from '../../components/ui/Modal';
import { Badge } from '../../components/ui/Badge';
import { productsApi } from '../../api/productsApi';
import { useResource } from '../../hooks/useResource';
import { stockLabels } from '../../config/stock';
import type { Category } from '../../types/category';

const LIMIT = 100;

export function CategoryProductsModal({ category, onClose }: { category: Category; onClose: () => void }) {
  const fetcher = useCallback(
    () => productsApi.list({ categoryId: category.id, page: 1, pageSize: LIMIT }),
    [category.id],
  );
  const { data, loading, error } = useResource(fetcher);

  return (
    <Modal
      title={`Productos de ${category.name}`}
      onClose={onClose}
      footer={
        <>
          <Link className="btn btn--outline" to={`/inventario?categoria=${category.id}`}>Ver en inventario</Link>
          <button className="btn btn--primary" onClick={onClose}>Cerrar</button>
        </>
      }
    >
      {loading && <p className="center">Cargando...</p>}
      {error && <div className="alert alert--error">{error}</div>}
      {data && data.items.length === 0 && <p className="empty">Esta categoría aún no tiene productos.</p>}
      {data && data.items.length > 0 && (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Código</th><th>Producto</th><th>Stock</th><th>Estado</th></tr>
              </thead>
              <tbody>
                {data.items.map((p) => (
                  <tr key={p.id}>
                    <td className="cell-main">{p.code}</td>
                    <td>{p.name}</td>
                    <td>{p.stock}</td>
                    <td><Badge tone={stockLabels[p.stock_status].tone}>{stockLabels[p.stock_status].label}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.total > LIMIT && (
            <p className="cell-sub" style={{ marginTop: '0.75rem' }}>
              Mostrando {LIMIT} de {data.total}. Usa "Ver en inventario" para ver todos.
            </p>
          )}
        </>
      )}
    </Modal>
  );
}