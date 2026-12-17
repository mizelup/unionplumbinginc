import { useState, type FormEvent } from 'react';
import { Modal } from '../../components/ui/Modal';
import { customersApi } from '../../api/customersApi';
import { ApiError } from '../../api/httpClient';
import type { Customer } from '../../types/customer';

interface Props {
  customer?: Customer;
  onClose: () => void;
  onSaved: (created: boolean) => void;
}

export function CustomerFormModal({ customer, onClose, onSaved }: Props) {
  const [propertyName, setPropertyName] = useState(customer?.property_name ?? '');
  const [contactName, setContactName] = useState(customer?.contact_name ?? '');
  const [phone, setPhone] = useState(customer?.phone ?? '');
  const [email, setEmail] = useState(customer?.email ?? '');
  const [address, setAddress] = useState(customer?.address ?? '');
  const [doorNumber, setDoorNumber] = useState(customer?.door_number ?? '');
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors([]);
    setSubmitting(true);
    const payload = { propertyName, contactName, phone, email, address, doorNumber };
    try {
      if (customer) await customersApi.update(customer.id, payload);
      else await customersApi.create(payload);
      onSaved(!customer);
    } catch (err) {
      if (err instanceof ApiError) setErrors([err.message, ...Object.values(err.errors ?? {}).flat()]);
      else setErrors(['Error inesperado']);
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={customer ? 'Editar cliente' : 'Nuevo cliente'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" form="customer-form" className="btn btn--primary" disabled={submitting}>
            {submitting ? 'Guardando...' : 'Guardar'}
          </button>
        </>
      }
    >
      <form id="customer-form" onSubmit={onSubmit}>
        {errors.length > 0 && <div className="alert alert--error">{errors.map((m) => <p key={m}>{m}</p>)}</div>}

        <div className="form-grid">
          <div className="field">
            <label htmlFor="c-prop">Nombre de la propiedad</label>
            <input id="c-prop" value={propertyName} onChange={(e) => setPropertyName(e.target.value)} maxLength={150} />
          </div>
          <div className="field">
            <label htmlFor="c-contact">Nombre del encargado</label>
            <input id="c-contact" value={contactName} onChange={(e) => setContactName(e.target.value)} maxLength={120} />
          </div>
          <div className="field">
            <label htmlFor="c-phone">Teléfono</label>
            <input id="c-phone" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} />
          </div>
          <div className="field">
            <label htmlFor="c-email">Correo</label>
            <input id="c-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={255} />
          </div>
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="c-address">Dirección de la propiedad</label>
            <input id="c-address" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={250} />
          </div>
          <div className="field">
            <label htmlFor="c-door">Número de puerta</label>
            <input id="c-door" value={doorNumber} onChange={(e) => setDoorNumber(e.target.value)} maxLength={30} />
          </div>
        </div>
        <small style={{ color: 'var(--text-muted)' }}>Todos los campos son opcionales, pero indica al menos la propiedad o el encargado.</small>
      </form>
    </Modal>
  );
}