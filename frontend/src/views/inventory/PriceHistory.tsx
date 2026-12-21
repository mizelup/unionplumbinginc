import { useCallback } from 'react';
import { Badge } from '../../components/ui/Badge';
import { productsApi } from '../../api/productsApi';
import { useResource } from '../../hooks/useResource';
import { formatDate, formatDateTime, formatMoney } from '../../utils/format';
import type { PriceStatus } from '../../types/product';

const statusInfo: Record<PriceStatus, { label: string; tone: 'neutral' | 'warning' | 'success' }> = {
  auto: { label: 'Automático', tone: 'neutral' },
  pending_review: { label: 'En revisión', tone: 'warning' },
  approved: { label: 'Aprobado', tone: 'success' },
};

export function PriceHistory({ productId, isAdmin }: { productId: string; isAdmin: boolean }) {
  const fetcher = useCallback(() => productsApi.priceHistory(productId), [productId]);
  const { data, loading, error } = useResource(fetcher);

  if (loading) return <p className="cell-sub">Cargando historial...</p>;
  if (error) return <div className="alert alert--error" style={{ margin: 0 }}>{error}</div>;
  if (!data?.length) return <p className="cell-sub">Sin historial.</p>;

  return (
    <table className="history-table">
      <thead>
        <tr>
          <th>Registrado</th>
          <th>Fecha de compra</th>
          <th>Costo</th>
          <th>Taxes</th>
          <th>Precio de venta</th>
          {isAdmin && <th>Utilidad</th>}
          <th>Estado</th>
          <th>Por</th>
        </tr>
      </thead>
      <tbody>
        {data.map((h) => (
          <tr key={h.id}>
            <td>{formatDateTime(h.created_at)}</td>
            <td>{formatDate(h.purchased_at)}</td>
            <td>{formatMoney(h.purchase_price)}</td>
            <td>{formatMoney(h.tax_amount)}</td>
            <td>{formatMoney(h.sale_price)}</td>
            {isAdmin && <td>{formatMoney(h.profit)}</td>}
            <td><Badge tone={statusInfo[h.price_status].tone}>{statusInfo[h.price_status].label}</Badge></td>
            <td>{h.created_by_name ?? '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}