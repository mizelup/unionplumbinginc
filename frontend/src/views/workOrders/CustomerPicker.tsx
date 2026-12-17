import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { customersApi } from '../../api/customersApi';
import { useDebounce } from '../../hooks/useDebounce';
import type { Customer } from '../../types/customer';

export type PickedCustomer = Pick<
  Customer, 'id' | 'property_name' | 'contact_name' | 'phone' | 'email' | 'address' | 'door_number'
>;

interface Props { value: PickedCustomer | null; onChange: (c: PickedCustomer | null) => void }

const label = (c: PickedCustomer) => c.property_name ?? c.contact_name ?? 'Sin nombre';

export function CustomerPicker({ value, onChange }: Props) {
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 300);
  const [results, setResults] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (value) return;
    let cancelled = false;
    setLoading(true);
    customersApi
      .list({ q: debounced || undefined, page: 1, pageSize: 8 })
      .then((r) => { if (!cancelled) setResults(r.items); })
      .catch(() => { if (!cancelled) setResults([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [debounced, value]);

  if (value) {
    return (
      <div className="selected-card">
        <div>
          <strong>{label(value)}</strong>
          {value.property_name && value.contact_name && <div className="cell-sub">Encargado: {value.contact_name}</div>}
          <div className="cell-sub">
            {[value.phone, value.email].filter(Boolean).join(' · ') || 'Sin contacto'}
          </div>
          <div className="cell-sub">
            {[value.address, value.door_number && `Puerta ${value.door_number}`].filter(Boolean).join(' · ') || 'Sin dirección'}
          </div>
        </div>
        <button type="button" className="icon-btn" aria-label="Cambiar propiedad" onClick={() => onChange(null)}>
          <X size={15} />
        </button>
      </div>
    );
  }

  return (
    <div>
            <div className="search-box">
        <Search size={16} />
        <input
          className="search-box__input" placeholder="Buscar propiedad por nombre, teléfono o dirección"
          value={search} onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {loading && <p className="cell-sub">Buscando...</p>}
      {!loading && results.length === 0 && <p className="cell-sub">Sin resultados.</p>}
      <div className="pick-list">
        {results.map((c) => (
          <button key={c.id} type="button" className="pick-row" disabled={c.is_banned} onClick={() => onChange(c)} style={{ textAlign: 'left' }}>
            <span className="pick-row__main">
              <span className="cell-main">{label(c)}</span>
              <span className="cell-sub">{[c.address, c.phone].filter(Boolean).join(' · ') || '—'}</span>
            </span>
            {c.is_banned && <Badge tone="danger">Vetada</Badge>}
          </button>
        ))}
      </div>
    </div>
  );
}