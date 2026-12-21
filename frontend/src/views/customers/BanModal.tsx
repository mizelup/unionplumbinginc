import { useState, type FormEvent } from 'react';
import { Modal } from '../../components/ui/Modal';
import { customersApi } from '../../api/customersApi';
import { ApiError } from '../../api/httpClient';
import type { Customer } from '../../types/customer';

interface Props {
  customer: Customer;
  name: string;
  onClose: () => void;
  onDone: () => void;
}

export function BanModal({ customer, name, onClose, onDone }: Props) {
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors([]);
    setSubmitting(true);
    try {
      await customersApi.ban(customer.id, reason);
      onDone();
    } catch (err) {
      if (err instanceof ApiError) setErrors([err.message, ...Object.values(err.errors ?? {}).flat()]);
      else setErrors(['Error inesperado']);
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title="Vetar propiedad"
      size="sm"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" form="ban-form" className="btn btn--danger" disabled={submitting}>
            {submitting ? 'Guardando...' : 'Vetar'}
          </button>
        </>
      }
    >
      <form id="ban-form" onSubmit={onSubmit}>
        {errors.length > 0 && <div className="alert alert--error">{errors.map((m) => <p key={m}>{m}</p>)}</div>}
        <p style={{ marginTop: 0 }}>Vas a vetar a <strong>{name}</strong>. Podrás levantar el veto cuando quieras.</p>
        <div className="field">
          <label htmlFor="ban-reason">Motivo</label>
          <textarea id="ban-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Ej. Facturas vencidas sin pagar" required autoFocus />
        </div>
      </form>
    </Modal>
  );
}