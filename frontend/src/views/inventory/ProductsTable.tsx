import { Fragment } from 'react';
import { BadgeCheck, ChevronDown, ChevronUp, ImageOff, Pencil, Trash2 } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { stockLabels } from '../../config/stock';
import { formatDate, formatMoney } from '../../utils/format';
import type { Product } from '../../types/product';
import { PriceHistory } from './PriceHistory';

interface Props {
  items: Product[];
  hasPrices: boolean;
  isAdmin: boolean;
  canEdit: boolean;
  expanded: Set<string>;
  onToggle: (id: string) => void;
  onEdit: (p: Product) => void;
  onApprove: (p: Product) => void;
  onArchive: (p: Product) => void;
}

export function ProductsTable({ items, hasPrices, isAdmin, canEdit, expanded, onToggle, onEdit, onApprove, onArchive }: Props) {
  const colSpan = 6 + (hasPrices ? 1 : 0) + (isAdmin ? 1 : 0) + (canEdit ? 1 : 0);

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Producto</th>
            <th>Categoría</th>
            <th>Proveedor</th>
            <th>Stock</th>
            <th>Estado</th>
            {hasPrices && <th>Precio de venta</th>}
            {isAdmin && <th>Utilidad</th>}
            <th>Última compra</th>
            {canEdit && <th className="th-actions">Acciones</th>}
          </tr>
        </thead>
        <tbody>
          {items.length === 0 && (
            <tr><td colSpan={colSpan} className="empty">No hay productos que coincidan.</td></tr>
          )}
          {items.map((p) => {
            const open = expanded.has(p.id);
            const stock = stockLabels[p.stock_status];
            const pending = p.price_status === 'pending_review';
            const margin = p.profit && p.sale_price ? (Number(p.profit) / Number(p.sale_price)) * 100 : null;

            return (
              <Fragment key={p.id}>
                <tr>
                  <td>
                    <div className="product-cell">
                      {p.image_url
                        ? <img className="thumb" src={p.image_url} alt="" loading="lazy" />
                        : <span className="thumb thumb--empty"><ImageOff size={18} /></span>}
                      <div>
                        <div className="cell-main">{p.name}</div>
                        <div className="cell-sub">{p.code}</div>
                      </div>
                    </div>
                  </td>
                  <td>{p.category_name}</td>
                  <td>{p.supplier ?? '—'}</td>
                  <td>
                    <div className="cell-main">{p.stock}</div>
                    <div className="cell-sub">{p.min_stock === null ? 'Sin mínimo' : `Mín. ${p.min_stock}`}</div>
                  </td>
                  <td><Badge tone={stock.tone}>{stock.label}</Badge></td>
                  {hasPrices && (
                    <td>
                      <button className="price-toggle" onClick={() => onToggle(p.id)} aria-expanded={open} title="Ver precios anteriores">
                        {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        {pending ? <Badge tone="warning">En revisión</Badge> : formatMoney(p.sale_price)}
                      </button>
                      <div className="cell-sub">Costo {formatMoney(p.purchase_price)} + {formatMoney(p.tax_amount)} taxes</div>
                    </td>
                  )}
                  {isAdmin && (
                    <td>
                      {p.profit ? (
                        <>
                          <div className="cell-main">{formatMoney(p.profit)}</div>
                          {margin !== null && <div className="cell-sub">{margin.toFixed(1)}% del precio</div>}
                        </>
                      ) : '—'}
                    </td>
                  )}
                  <td>{formatDate(p.purchased_at)}</td>
                  {canEdit && (
                    <td>
                      <div className="row-actions">
                        {isAdmin && pending && (
                          <button className="icon-btn" title="Aprobar precio" aria-label="Aprobar precio" onClick={() => onApprove(p)}>
                            <BadgeCheck size={15} />
                          </button>
                        )}
                        <button className="icon-btn" title="Editar" aria-label="Editar" onClick={() => onEdit(p)}>
                          <Pencil size={15} />
                        </button>
                        {isAdmin && (
                          <button className="icon-btn" title="Archivar" aria-label="Archivar" onClick={() => onArchive(p)}>
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
                {open && hasPrices && (
                  <tr className="history-row">
                    <td colSpan={colSpan}>
                      <PriceHistory productId={p.id} isAdmin={isAdmin} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}