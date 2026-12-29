import { useEffect, useState } from 'react';
import { Plus, Search, Wrench, X } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { machinesApi } from '../../api/machinesApi';
import { useDebounce } from '../../hooks/useDebounce';
import { machineStatusLabels, type Machine } from '../../types/machine';
import '../../styles/machinery.css';

export interface MachineLine { machineId: string; code: string; name: string }

interface Props { lines: MachineLine[]; onChange: (lines: MachineLine[]) => void }

// Cada máquina es una unidad: no lleva cantidad, solo se asigna (y vuelve al terminar)
export function MachinesPicker({ lines, onChange }: Props) {
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 300);
  const [results, setResults] = useState<Machine[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    machinesApi
      .list({ q: debounced || undefined, page: 1, pageSize: 50 })
      .then((r) => { if (!cancelled) setResults(r.items); })
      .catch(() => { if (!cancelled) setResults([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [debounced]);

  const added = new Set(lines.map((l) => l.machineId));
  const available = results.filter((m) => !added.has(m.id));

  return (
    <div className="picker">
      <div className="picker__col">
        <h4>Maquinaria</h4>
        <div className="search-box">
          <Search size={16} />
          <input className="search-box__input" placeholder="Buscar por código o nombre" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="pick-scroll">
          {available.map((m) => {
            const st = machineStatusLabels[m.effective_status];
            const blocked = m.status === 'maintenance';
            return (
              <div key={m.id} className={`picker__item ${blocked ? 'picker__item--disabled' : ''}`}>
                <span className="thumb thumb--empty"><Wrench size={16} /></span>
                <div>
                  <div className="cell-main">{m.name}</div>
                  <div className="cell-sub">{m.code}</div>
                </div>
                <span className="machine-pick__tag"><Badge tone={st.tone}>{st.label}</Badge></span>
                <button
                  type="button" className="icon-btn" disabled={blocked} title={blocked ? 'En mantenimiento' : 'Agregar'}
                  aria-label={`Agregar ${m.name}`}
                  onClick={() => onChange([...lines, { machineId: m.id, code: m.code, name: m.name }])}
                >
                  <Plus size={15} />
                </button>
              </div>
            );
          })}
          {!loading && available.length === 0 && <p className="cell-sub">{results.length ? 'Ya agregaste todas.' : 'Sin maquinaria registrada.'}</p>}
          {loading && <p className="cell-sub">Cargando...</p>}
        </div>
      </div>

      <div className="picker__col">
        <h4>Maquinaria de la orden ({lines.length})</h4>
        {lines.length === 0 && <p className="cell-sub">Aún no hay maquinaria.</p>}
        {lines.map((l) => (
          <div key={l.machineId} className="picker__item">
            <div>
              <div className="cell-main">{l.name}</div>
              <div className="cell-sub">{l.code}</div>
            </div>
            <button type="button" className="icon-btn" aria-label="Quitar" onClick={() => onChange(lines.filter((x) => x.machineId !== l.machineId))}>
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
