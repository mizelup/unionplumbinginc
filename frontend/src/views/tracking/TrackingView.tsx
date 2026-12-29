import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Maximize2, Square, Truck as TruckIcon } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { RouteMap } from '../../components/maps/RouteMap';
import { ShiftPanel } from '../../components/tracking/ShiftPanel';
import { trackingApi } from '../../api/trackingApi';
import { geoApi } from '../../api/geoApi';
import { trucksApi } from '../../api/trucksApi';
import { ApiError } from '../../api/httpClient';
import { useAuth } from '../../hooks/useAuth';
import { useResource } from '../../hooks/useResource';
import { formatAgo, isOnline, POLL_EVERY_MS } from '../../config/tracking';
import { orderCode } from '../../config/workOrders';
import type { MapTruck, TruckShift } from '../../types/tracking';
import type { RouteOption } from '../../types/geo';

const NO_ROUTES: RouteOption[] = [];
const noop = () => undefined;

function statusOf(s: TruckShift) {
  if (s.seen_ago === null) return <Badge tone="neutral">Esperando GPS</Badge>;
  return isOnline(s) ? <Badge tone="success">En vivo</Badge> : <Badge tone="warning">Sin señal</Badge>;
}

export default function TrackingView() {
  const { user } = useAuth();
  const isDriver = user?.role === 'truck_owner';
  const isAdmin = user?.role === 'admin';

  const [shifts, setShifts] = useState<TruckShift[] | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string | null>(null); // camión que sigue el mapa
  const [traffic, setTraffic] = useState(false);
  const [fitKey, setFitKey] = useState(0);
  const all = useResource(trucksApi.overview);
  const geo = useResource(geoApi.capabilities);

  const load = useCallback(async () => {
    try {
      setShifts(await trackingApi.live());
      setError('');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Sin conexión. El mapa puede estar desactualizado.');
    }
  }, []);

  // Se actualiza solo mientras la página está a la vista
  useEffect(() => {
    const tick = () => { if (document.visibilityState === 'visible') void load(); };
    tick();
    const timer = window.setInterval(tick, POLL_EVERY_MS);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [load]);

  const onMap = useMemo(
    () => (shifts ?? []).flatMap((s): MapTruck[] => (s.lat === null || s.lng === null ? [] : [{
      id: s.id, number: s.truck_number, lat: s.lat, lng: s.lng, online: isOnline(s),
      label: `Camión ${s.truck_number} · ${s.user_name}`,
    }])),
    [shifts],
  );
  const unfollow = useCallback(() => setSelected(null), []);

  const active = new Set((shifts ?? []).map((s) => s.truck_id));
  const idle = isDriver ? [] : (all.data?.trucks ?? []).filter((t) => t.is_active && !active.has(t.id));

  const endShift = async (s: TruckShift) => {
    if (!window.confirm(`¿Terminar el ${s.kind === 'trip' ? 'viaje' : 'turno'} de ${s.user_name}? Dejará de compartir su ubicación.`)) return;
    try {
      await trackingApi.stop(s.id);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'No se pudo terminar el turno');
    }
  };

  return (
    <>
      <PageHeader
        title="Rastreo de camiones"
        subtitle={isDriver ? 'Comparte tu ubicación durante tu turno' : 'Ubicación en vivo de los camiones con un turno o viaje activo'}
        crumbs={[{ label: 'Rastreo de camiones' }]}
      />

      {error && <div className="alert alert--error" style={{ marginTop: '1rem' }}>{error}</div>}
      {isDriver && <ShiftPanel onChange={() => void load()} />}

      <div className="tracking-grid">
        <section className="panel tracking-map">
          <div className="tracking-map__tools">
            {geo.data?.traffic && (
              <label className="check-inline">
                <input type="checkbox" checked={traffic} onChange={(e) => setTraffic(e.target.checked)} /> Ver tráfico
              </label>
            )}
            <button type="button" className="btn btn--outline" disabled={!onMap.length} onClick={() => { setSelected(null); setFitKey((k) => k + 1); }}>
              <Maximize2 size={15} /> {isDriver ? 'Centrar' : 'Ver todos'}
            </button>
          </div>
          <RouteMap
            origin={null} destination={null} routes={NO_ROUTES} selected={0} onSelect={noop}
            showTraffic={traffic} trucks={onMap} truckId={selected} onTruck={setSelected} trucksFitKey={fitKey} onUserMove={unfollow}
          />
        </section>

        <section className="panel">
          <h3 className="panel__title">Activos ({shifts?.length ?? 0})</h3>
          {shifts === null && !error && <p className="cell-sub">Cargando...</p>}
          {shifts?.length === 0 && (
            <EmptyState icon={TruckIcon} title="Sin camiones en ruta" text="Aparecen aquí cuando el encargado inicia su turno o viaje." />
          )}
          <ul className="tracking-list">
            {shifts?.map((s) => (
              <li key={s.id} className={s.id === selected ? 'active' : ''}>
                <button type="button" className="tracking-list__main" disabled={s.lat === null} onClick={() => setSelected(s.id)}>
                  <span className="tracking-list__head"><b>Camión {s.truck_number}</b>{statusOf(s)}</span>
                  <span>{s.user_name}</span>
                  <span className="cell-sub">
                    {s.kind === 'trip' ? 'En viaje' : 'En turno'}
                    {s.seen_ago !== null && ` · última señal ${formatAgo(s.seen_ago)}`}
                    {s.located_ago !== null && s.seen_ago !== null && s.located_ago - s.seen_ago > 120 && ` · posición de ${formatAgo(s.located_ago)}`}
                  </span>
                </button>
                {(s.order_id || isAdmin) && (
                  <div className="tracking-list__foot">
                    {s.order_id && s.order_number !== null && (
                      <Link to={`/work-orders/${s.order_id}`}>{orderCode(s.order_number)} · {s.order_name}</Link>
                    )}
                    {isAdmin && (
                      <button type="button" className="btn btn--ghost" onClick={() => void endShift(s)}><Square size={13} /> Terminar</button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>

          {idle.length > 0 && (
            <>
              <h3 className="panel__title" style={{ marginTop: '1.25rem' }}>Sin turno activo ({idle.length})</h3>
              <ul className="tracking-idle">
                {idle.map((t) => (
                  <li key={t.id}>
                    <Link to={`/bodega/camiones/${t.id}`}>Camión {t.number}</Link>
                    <span className="cell-sub">{t.owners.length ? t.owners.map((o) => o.name).join(', ') : 'Sin encargado'}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </>
  );
}
