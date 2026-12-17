import { useState, type FormEvent } from 'react';
import { Modal } from '../../components/ui/Modal';
import { productsApi } from '../../api/productsApi';
import { ApiError } from '../../api/httpClient';
import { formatMoney } from '../../utils/format';
import type { Product } from '../../types/product';

interface Props {
  product: Product;
  onClose: () => void;
  onDone: () => void;
}

export function ApproveReviewModal({ product, onClose, onDone }: Props) {
  const [increment, setIncrement] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const costWithTax = Number(product.purchase_price) + Number(product.tax_amount);
  const sale = Number(increment) > 0 ? costWithTax + Number(increment) : null;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await productsApi.approveReview(product.id, Number(increment));
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error inesperado');
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title="Aprobar precio en revisión"
      size="sm"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" form="approve-form" className="btn btn--primary" disabled={submitting}>
            {submitting ? 'Guardando...' : 'Aprobar'}
          </button>
        </>
      }
    >
      <form id="approve-form" onSubmit={onSubmit}>
        {error && <div className="alert alert--error"><p>{error}</p></div>}
        <p style={{ marginTop: 0 }}><strong>{product.name}</strong> ({product.code})</p>

        <div className="price-preview">
          <div><span>Costo</span><strong>{formatMoney(product.purchase_price)}</strong></div>
          <div><span>Taxes</span><strong>+ {formatMoney(product.tax_amount)}</strong></div>
          <div><span>Costo con taxes</span><strong>{formatMoney(costWithTax)}</strong></div>
        </div>

        <div className="field" style={{ marginTop: '1rem' }}>
          <label htmlFor="inc">Incremento a aplicar (USD)</label>
          <input id="inc" type="number" min="0.01" step="0.01" value={increment} onChange={(e) => setIncrement(e.target.value)} required autoFocus />
        </div>

        {sale !== null && (
          <div className="price-preview"><div className="price-preview__total">
            <span>Precio de venta</span><strong>{formatMoney(sale)}</strong>
          </div></div>
        )}
      </form>
    </Modal>
  );
}