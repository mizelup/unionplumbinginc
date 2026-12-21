import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { LocateFixed, Search } from 'lucide-react';
import { geoApi } from '../../api/geoApi';
import { ApiError } from '../../api/httpClient';
import type { Place } from '../../types/geo';

interface Props {
  label: string;
  place: Place | null;
  onChange: (p: Place | null) => void;
  initialQuery?: string;
  autoSearch?: boolean;      // busca sola al abrir (para la dirección de la propiedad)
  allowLocate?: boolean;     // botón "usar mi ubicación"
  near?: { lat: number; lng: number };
}

// La búsqueda se hace con Enter o con el botón (no mientras se escribe) para cuidar la cuota diaria del servicio
export function PlaceSearch({ label, place, onChange, initialQuery = '', autoSearch, allowLocate, near }: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<Place[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const autoDone = useRef(false);

  const search = async (auto = false) => {
    const q = query.trim();
    if (q.length < 3) { setError('Escribe al menos 3 caracteres'); return; }
    setBusy(true);
    setError('');
    try {
      const found = await geoApi.geocode(q, near);
      if (found.length === 0) { setError('No se encontró esa dirección'); setResults([]); return; }
      if (auto) { onChange(found[0]); setResults([]); } // al abrir, se toma la primera y el usuario la puede cambiar
      else setResults(found);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error inesperado');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!autoSearch || autoDone.current || !initialQuery.trim() || place) return;
    autoDone.current = true; // evita la doble ejecución del modo estricto de React
    void search(true);
    // solo al montar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const locate = () => {
    if (!navigator.geolocation) { setError('Tu navegador no permite obtener la ubicación'); return; }
    setBusy(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange({ label: 'Mi ubicación actual', lat: pos.coords.latitude, lng: pos.coords.longitude });
        setQuery('');
        setBusy(false);
      },
      () => { setError('No se pudo obtener tu ubicación (revisa el permiso del navegador)'); setBusy(false); },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); void search(); }
  };

  return (
    <div className="field place-search">
      <label>{label}</label>
      <div className="place-search__row">
        <input
          value={query} placeholder="Dirección, ciudad o lugar" onKeyDown={onKey}
          onChange={(e) => { setQuery(e.target.value); if (place) onChange(null); }}
        />
        <button type="button" className="btn btn--outline" onClick={() => search()} disabled={busy} aria-label={`Buscar ${label}`}>
          <Search size={16} />
        </button>
        {allowLocate && (
          <button type="button" className="btn btn--outline" onClick={locate} disabled={busy} title="Usar mi ubicación actual" aria-label="Usar mi ubicación actual">
            <LocateFixed size={16} />
          </button>
        )}
      </div>

      {place && <small className="place-search__ok">✓ {place.label}</small>}
      {error && <small style={{ color: 'var(--danger)' }}>{error}</small>}

      {results.length > 0 && (
        <ul className="place-search__results">
          {results.map((r) => (
            <li key={`${r.lat},${r.lng}`}>
              <button type="button" onClick={() => { onChange(r); setQuery(r.label); setResults([]); }}>{r.label}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
