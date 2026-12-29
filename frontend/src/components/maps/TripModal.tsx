import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Crosshair, Flag, Navigation, Play, Square } from 'lucide-react';
import { ModalShell } from '../../views/workOrders/ModalShell';
import { geoApi } from '../../api/geoApi';
import { ApiError } from '../../api/httpClient';
import { useGeoTracking } from '../../hooks/useGeoTracking';
import { useTracking } from '../../hooks/useTracking';
import { ShareConsent } from '../tracking/ShareConsent';
import { formatDuration } from '../../config/maps';
import { clockIn, cumulative, formatDistance, haversine, nearest, type LL } from '../../utils/geoMath';
import type { Place, RouteOption, RoutePlan } from '../../types/geo';
import { RouteMap } from './RouteMap';

interface Props { plan: RoutePlan; orderId: string; onClose: () => void }
type Phase = 'loading' | 'preview' | 'driving' | 'done';

const ARRIVE_M = 60;          // a esta distancia de una parada se da por llegada
const OFF_ROUTE_M = 120;      // más lejos que esto de la ruta = te saliste
const REROUTE_MIN_MS = 20_000;
const REFRESH_MS = 5 * 60_000; // se recalcula cada 5 min para actualizar el tráfico

const REDO_MSG = 'Esta ruta se guardó sin las coordenadas exactas. Edita la orden, abre "Buscar ruta en el mapa", vuelve a seleccionar la ruta y guarda.';

const msg = (e: unknown) => (e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Error inesperado');

// "Cómo llegar": muestra la ruta elegida en la orden y, con "Iniciar viaje", te sigue en el mapa
export function TripModal({ plan, orderId, onClose }: Props) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [pts, setPts] = useState<Place[]>([]);          // salida, paradas y destino de la ruta guardada
  const [route, setRoute] = useState<RouteOption | null>(null); // ruta de vista previa
  const [live, setLive] = useState<RouteOption | null>(null);   // ruta recalculada desde tu ubicación
  const [visited, setVisited] = useState(0);            // cuántos de los puntos (sin contar la salida) ya pasaste
  const [follow, setFollow] = useState(true);
  const [error, setError] = useState('');
  const [warn, setWarn] = useState('');
  const [shareError, setShareError] = useState('');

  const { position, error: gpsError } = useGeoTracking(phase === 'driving');
  const st = useRef({ visited: 0, lastReroute: 0, off: 0, busy: false, traffic: false });
  const posRef = useRef(position);
  posRef.current = position;

  // Compartir la ubicación con la oficina solo durante este viaje, si el encargado acepta
  const { trucks, shift, start: startSharing, stop: stopSharing } = useTracking();
  const [accepted, setAccepted] = useState(false);
  const [pickedTruck, setPickedTruck] = useState('');
  const truckId = pickedTruck || trucks[0]?.id || '';
  const canShare = trucks.length > 0 && !shift; // con un turno activo ya se está compartiendo
  const tripShare = useRef<{ over: boolean; id: string | null }>({ over: true, id: null });

  const endSharing = useCallback(() => {
    const t = tripShare.current;
    if (t.over) return;
    t.over = true;
    if (t.id) void stopSharing(t.id);
  }, [stopSharing]);

  const beginSharing = async () => {
    const t = { over: false, id: null as string | null };
    tripShare.current = t;
    try {
      t.id = (await startSharing({ truckId, kind: 'trip', orderId })).id;
      if (t.over) void stopSharing(t.id); // el viaje terminó mientras se iniciaba
    } catch (e) {
      setShareError(`No se está compartiendo tu ubicación con la oficina: ${msg(e)}`);
    }
  };

  // Al llegar, finalizar, cerrar la ventana o cambiar de pantalla se deja de compartir
  useEffect(() => { if (phase === 'done') endSharing(); }, [phase, endSharing]);
  useEffect(() => endSharing, [endSharing]);

  // 1) Cargar la ruta guardada: coordenadas de cada punto y la ruta con indicaciones
  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const out: Place[] = [];
        for (const s of plan.stops) {
          if (s.lat != null && s.lng != null) out.push({ label: s.address || s.name, lat: s.lat, lng: s.lng });
          else {
            // Una salida con "Mi ubicación actual" no se puede volver a buscar por dirección
            if (/ubicaci[oó]n actual/i.test(s.address) || /ubicaci[oó]n actual/i.test(s.name)) throw new Error(REDO_MSG);
            // rutas guardadas antes de esta versión no traen coordenadas: se buscan por dirección
            const found = await geoApi.geocode(s.address || s.name);
            if (!found[0]) throw new Error(`No se encontró la dirección de "${s.name}". ${REDO_MSG}`);
            out.push(found[0]);
          }
        }
        if (off) return;
        // si dos puntos seguidos quedan a más de 1,500 km, la búsqueda por dirección se equivocó de lugar
        for (let k = 1; k < out.length; k++) {
          if (haversine([out[k - 1].lat, out[k - 1].lng], [out[k].lat, out[k].lng]) > 1_500_000) throw new Error(REDO_MSG);
        }
        setPts(out);
        const r = await geoApi.route(out[0], out[out.length - 1], out.slice(1, -1), true);
        if (off) return;
        setRoute(r[0]);
        setPhase('preview');
      } catch (e) {
        if (!off) setError(msg(e));
      }
    })();
    return () => { off = true; };
  }, [plan]);

  const targets = useMemo(() => pts.slice(1), [pts]);

  // 2) Recalcular desde tu ubicación hasta lo que falta
  const reroute = async (p: { lat: number; lng: number }, done: number) => {
    const s = st.current;
    if (s.busy) return;
    s.busy = true; s.lastReroute = Date.now(); s.off = 0;
    try {
      const rem = targets.slice(done);
      const from: Place = { label: 'Mi ubicación', lat: p.lat, lng: p.lng };
      const r = await geoApi.route(from, rem[rem.length - 1], rem.slice(0, -1), true);
      s.traffic = r[0].traffic;
      setLive(r[0]);
      setWarn('');
    } catch (e) {
      setWarn(`No se pudo recalcular la ruta (${msg(e)}). Se mantiene la anterior.`);
    } finally {
      s.busy = false;
    }
  };

  // 3) Cada vez que llega una ubicación: ¿llegaste a una parada? ¿te saliste de la ruta?
  useEffect(() => {
    if (phase !== 'driving' || !position || targets.length === 0) return;
    const here: LL = [position.lat, position.lng];
    const s = st.current;

    const t = targets[s.visited];
    if (t && haversine(here, [t.lat, t.lng]) < ARRIVE_M) {
      s.visited += 1;
      setVisited(s.visited);
      if (s.visited >= targets.length) { setPhase('done'); return; }
      void reroute(position, s.visited);
      return;
    }
    if (!live) { void reroute(position, s.visited); return; } // primera ubicación

    if (nearest(live.coordinates, here).dist > OFF_ROUTE_M) s.off += 1; else s.off = 0;
    if (s.off >= 2 && Date.now() - s.lastReroute > REROUTE_MIN_MS) void reroute(position, s.visited);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position]);

  // 4) Actualizar el tráfico cada 5 minutos y mantener la pantalla encendida
  useEffect(() => {
    if (phase !== 'driving') return;
    const timer = window.setInterval(() => {
      const p = posRef.current;
      // sin tráfico en vivo la ruta no cambia: no se gasta la cuota diaria del servicio
      if (p && st.current.traffic) void reroute(p, st.current.visited);
    }, REFRESH_MS);

    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => undefined);
    return () => { window.clearInterval(timer); void lock?.release().catch(() => undefined); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const start = () => {
    st.current = { visited: 0, lastReroute: 0, off: 0, busy: false, traffic: false };
    setVisited(0); setLive(null); setFollow(true); setWarn('');
    setShareError('');
    setPhase('driving');
    if (canShare && accepted) void beginSharing();
  };
  const finish = () => { endSharing(); setAccepted(false); setPhase('preview'); setLive(null); };

  // ---- datos para mostrar
  const shown = live ?? route;
  const coords = shown?.coordinates ?? [];
  const cum = useMemo(() => cumulative(coords), [coords]);
  const total = cum[cum.length - 1] ?? 0;

  const here: LL | null = position ? [position.lat, position.lng] : null;
  const progress = live && here ? cum[nearest(live.coordinates, here).index] : 0;
  const ratio = total > 0 ? Math.max(0, total - progress) / total : 1;
  const remainingMin = shown ? Math.round(shown.duration_min * ratio) : 0;
  const remainingM = Math.max(0, total - progress);

  const next = live?.instructions?.find((i) => i.offset_m > progress + 15);
  const toManeuver = next ? Math.max(0, next.offset_m - progress) : null;
  const leg0 = live?.legs[0];
  const toStopM = leg0 ? Math.max(0, leg0.distance_km * 1000 - progress) : null;
  const remainingTargets = targets.slice(visited);
  const nextStop = remainingTargets[0];

  // minutos acumulados hasta cada punto (vista previa)
  const etas = useMemo(() => {
    let acc = 0;
    return (route?.legs ?? []).map((l) => (acc += l.duration_min));
  }, [route]);

  // ---- mapa
  const driving = phase === 'driving';
  const mapStops = driving ? remainingTargets.slice(0, -1) : pts.slice(1, -1);
  const mapDest = driving ? remainingTargets[remainingTargets.length - 1] ?? null : plan.round_trip ? null : pts[pts.length - 1] ?? null;

  return (
    <ModalShell title={driving ? 'En viaje' : 'Cómo llegar'} onClose={() => { if (!driving || window.confirm('¿Terminar el viaje?')) onClose(); }}>
      <div className="route-finder trip">
        {error && <div className="alert alert--error">{error}</div>}
        {phase === 'loading' && !error && <p className="cell-sub">Cargando la ruta de la orden...</p>}

        {driving && (
          <div className="trip-banner">
            {gpsError ? (
              <span>{gpsError}</span>
            ) : !position ? (
              <span>Buscando tu ubicación...</span>
            ) : !live ? (
              <span>Calculando la ruta desde donde estás...</span>
            ) : next && toManeuver !== null ? (
              <>
                <b>{formatDistance(toManeuver)}</b>
                <span>{next.text}</span>
              </>
            ) : (
              <span>Sigue recto hasta {nextStop ? nextStop.label.split(',')[0] : 'tu destino'}</span>
            )}
          </div>
        )}
        {warn && <div className="alert alert--error">{warn}</div>}
        {shareError && <div className="alert alert--error">{shareError}</div>}

        {phase !== 'loading' && (
          <RouteMap
            origin={driving ? null : pts[0] ?? null}
            destination={mapDest}
            stops={mapStops}
            routes={shown ? [shown] : []}
            selected={0}
            onSelect={() => undefined}
            showTraffic={shown?.traffic ?? false}
            position={driving ? position : null}
            follow={driving && follow}
            fit={!driving}
            onUserMove={() => setFollow(false)}
          />
        )}

        {driving && live && (
          <div className="trip-stats">
            <div><small>Llegada</small><b>{clockIn(remainingMin)}</b></div>
            <div><small>Tiempo</small><b>{formatDuration(remainingMin)}</b></div>
            <div><small>Distancia</small><b>{formatDistance(remainingM)}</b></div>
            {nextStop && toStopM !== null && <div><small>Siguiente parada</small><b>{formatDistance(toStopM)}</b></div>}
          </div>
        )}

        {phase === 'done' && (
          <div className="alert alert--success"><Flag size={15} /> Llegaste a todos los lugares de la ruta.</div>
        )}

        {/* Lista de puntos de la ruta */}
        {pts.length > 0 && phase !== 'loading' && (
          <ol className="route-steps">
            {pts.map((p, k) => {
              const isDone = k === 0 ? driving || phase === 'done' : k <= visited;
              const isNext = driving && k === visited + 1;
              const label = k === 0 ? 'Salida' : k === pts.length - 1 ? (plan.round_trip ? 'Regreso' : 'Destino') : `Parada ${k}`;
              return (
                <li key={k} className={`${isDone ? 'trip-done' : ''} ${isNext ? 'trip-next' : ''}`}>
                  <span className="route-steps__dot">{isDone ? <Check size={14} /> : k + 1}</span>
                  <div>
                    <b>{label}</b>: {plan.stops[k]?.name ?? ''}
                    <div className="cell-sub">
                      {p.label}
                      {!driving && k > 0 && etas[k - 1] !== undefined && ` · ~${clockIn(etas[k - 1])} saliendo ahora`}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {phase === 'preview' && route && (
          <>
            <p className="cell-sub">
              Total: <b>{formatDuration(route.duration_min)}</b> · {route.distance_km} km
              {route.traffic && route.delay_min >= 3 ? ` · incluye ${route.delay_min} min por tráfico` : ''}
            </p>
            {route.instructions && route.instructions.length > 0 && (
              <details className="trip-directions">
                <summary>Indicaciones paso a paso ({route.instructions.length})</summary>
                <ol>
                  {route.instructions.map((i, k) => (
                    <li key={k}>{i.text}{k < route.instructions!.length - 1 ? <span className="cell-sub"> · {formatDistance(route.instructions![k + 1].offset_m - i.offset_m)}</span> : null}</li>
                  ))}
                </ol>
              </details>
            )}
          </>
        )}

        {phase === 'preview' && canShare && (
          <ShareConsent trucks={trucks} truckId={truckId} onTruck={setPickedTruck} accepted={accepted} onAccepted={setAccepted} during="viaje" />
        )}

        <div className="form-actions">
          {phase === 'preview' && (
            <button type="button" className="btn btn--primary" onClick={start}><Play size={15} /> Iniciar viaje</button>
          )}
          {driving && !follow && (
            <button type="button" className="btn btn--outline" onClick={() => setFollow(true)}><Crosshair size={15} /> Centrar en mí</button>
          )}
          {driving && (
            <button type="button" className="btn btn--outline" onClick={finish}><Square size={15} /> Finalizar viaje</button>
          )}
          {phase === 'done' && (
            <button type="button" className="btn btn--primary" onClick={onClose}><Navigation size={15} /> Cerrar</button>
          )}
        </div>
        <p className="cell-sub">Mapa © OpenStreetMap · rutas © {shown?.traffic ? 'TomTom' : 'openrouteservice by HeiGIT'}. La ubicación solo se usa mientras el viaje está activo. La oficina solo la ve si aceptas compartirla o tienes un turno activo.</p>
      </div>
    </ModalShell>
  );
}
