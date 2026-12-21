import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Clock, Plus, Route as RouteIcon, Trash2, TrafficCone } from 'lucide-react';
import { ModalShell } from '../../views/workOrders/ModalShell';
import { Badge } from '../ui/Badge';
import { geoApi } from '../../api/geoApi';
import { ApiError } from '../../api/httpClient';
import { formatDuration } from '../../config/maps';
import type { PlanOption, Place, RouteOption, RoutePlan } from '../../types/geo';
import { PlaceSearch } from './PlaceSearch';
import { RouteMap } from './RouteMap';

interface Props {
  destination?: string; // dirección de la propiedad (se busca sola al abrir)
  onSelect?: (plan: RoutePlan | null) => void; // si se da, "Seleccionar" también guarda la ruta en la orden
  onClose: () => void;
}

interface Slot { key: number; place: Place | null }
type Mode = 'multi' | 'single';

const MAX_STOPS = 8;
const MAX_PLACES = 8;

// Se recuerda dentro de la sesión del navegador (no se guarda en disco): evita escribir la salida cada vez
let lastOrigin: Place | null = null;
let nextKey = 1;
const slot = (): Slot => ({ key: nextKey++, place: null });

// "Galena Park Drive, Draper, UT, USA" -> "Galena Park Drive"
const short = (p: Place) => p.label.split(',')[0];

export function RouteFinderModal({ destination = '', onSelect, onClose }: Props) {
  const [mode, setMode] = useState<Mode>('multi');
  const [origin, setOriginState] = useState<Place | null>(lastOrigin);

  // modo "varios lugares": lista de lugares a visitar (el sistema elige el orden)
  const [places, setPlaces] = useState<Slot[]>(() => [slot(), slot()]);
  const [roundTrip, setRoundTrip] = useState(false);
  const [plans, setPlans] = useState<PlanOption[]>([]);

  // modo "un destino": destino fijo + paradas en el orden que tú pones
  const [dest, setDest] = useState<Place | null>(null);
  const [stops, setStops] = useState<Slot[]>([]);
  const [routes, setRoutes] = useState<RouteOption[]>([]);

  const [selected, setSelected] = useState(0);   // la que se está viendo en el mapa
  const [chosen, setChosen] = useState<number | null>(null); // la que el usuario confirmó con "Seleccionar"
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [trafficOk, setTrafficOk] = useState(false);   // el servidor tiene TomTom configurado
  const [showTraffic, setShowTraffic] = useState(false);

  useEffect(() => {
    let off = false;
    geoApi.capabilities()
      .then((c) => { if (!off) { setTrafficOk(c.traffic); setShowTraffic(c.traffic); } })
      .catch(() => undefined);
    return () => { off = true; };
  }, []);

  const clearResult = () => { setRoutes([]); setPlans([]); setError(''); setChosen(null); };
  const setOrigin = (p: Place | null) => { lastOrigin = p; setOriginState(p); clearResult(); };
  const switchMode = (m: Mode) => { setMode(m); clearResult(); setSelected(0); };

  // ---- lista de lugares (modo multi)
  const addPlace = () => { setPlaces((s) => [...s, slot()]); clearResult(); };
  const removePlace = (key: number) => { setPlaces((s) => s.filter((x) => x.key !== key)); clearResult(); };
  const setPlace = (key: number, place: Place | null) => {
    setPlaces((s) => s.map((x) => (x.key === key ? { ...x, place } : x)));
    clearResult();
  };
  const movePlace = (index: number, dir: -1 | 1) => {
    setPlaces((s) => {
      const j = index + dir;
      if (j < 0 || j >= s.length) return s;
      const copy = [...s];
      [copy[index], copy[j]] = [copy[j], copy[index]];
      return copy;
    });
    clearResult();
  };

  // ---- destino y paradas (modo single)
  const changeDest = (p: Place | null) => { setDest(p); clearResult(); };
  const addStop = () => { setStops((s) => [...s, slot()]); clearResult(); };
  const removeStop = (key: number) => { setStops((s) => s.filter((x) => x.key !== key)); clearResult(); };
  const setStop = (key: number, place: Place | null) => {
    setStops((s) => s.map((x) => (x.key === key ? { ...x, place } : x)));
    clearResult();
  };
  const moveStop = (index: number, dir: -1 | 1) => {
    setStops((s) => {
      const j = index + dir;
      if (j < 0 || j >= s.length) return s;
      const copy = [...s];
      [copy[index], copy[j]] = [copy[j], copy[index]];
      return copy;
    });
    clearResult();
  };

  const placeList = places.map((s) => s.place).filter((p): p is Place => !!p);
  const placesReady = places.length >= 2 && places.every((s) => s.place);
  const stopPlaces = stops.map((s) => s.place).filter((p): p is Place => !!p);
  const stopsReady = stops.every((s) => s.place);

  const canFind = !!origin && !loading && (mode === 'multi' ? placesReady : !!dest && stopsReady);

  const find = async () => {
    if (!origin) return;
    setLoading(true);
    setError('');
    try {
      if (mode === 'multi') {
        setPlans(await geoApi.optimize(origin, placeList, roundTrip));
        setRoutes([]);
      } else if (dest) {
        setRoutes(await geoApi.route(origin, dest, stopPlaces));
        setPlans([]);
      }
      setSelected(0);
    } catch (e) {
      clearResult();
      setError(e instanceof ApiError ? e.message : 'Error inesperado');
    } finally {
      setLoading(false);
    }
  };

  // ---- lo que se dibuja en el mapa
  const result: RouteOption[] = mode === 'multi' ? plans : routes;
  const plan = mode === 'multi' ? plans[selected] : undefined;
  const planSeq = plan ? plan.order.map((i) => placeList[i]) : [];
  const mapStops = mode === 'multi' ? (roundTrip ? planSeq : planSeq.slice(0, -1)) : stopPlaces;
  const mapDest = mode === 'multi' ? (roundTrip ? null : planSeq[planSeq.length - 1] ?? null) : dest;
  // mientras no hay resultado se muestran los lugares ya elegidos
  const previewStops = mode === 'multi' && plans.length === 0 ? placeList : mapStops;

  const namesFor = (seq: Place[], back: boolean) => ['Salida', ...seq.map(short), ...(back ? ['Salida'] : [])];
  const singleNames = ['Salida', ...stops.map((_, i) => `Parada ${i + 1}`), 'Destino'];

  // Pasos de la ruta seleccionada: a dónde ir, en qué orden y a qué hora llegarías saliendo ahora
  const pointsFor = (i: number): Place[] =>
    !origin ? [] : mode === 'multi'
      ? [origin, ...plans[i].order.map((k) => placeList[k]), ...(roundTrip ? [origin] : [])]
      : [origin, ...stopPlaces, ...(dest ? [dest] : [])];

  const choose = (i: number | null) => {
    setChosen(i);
    if (!onSelect) return;
    if (i === null) { onSelect(null); return; }
    const r = result[i];
    const pts = pointsFor(i);
    onSelect({
      stops: pts.map((p, k) => ({ name: k === 0 ? 'Salida' : short(p), address: p.label, lat: p.lat, lng: p.lng })),
      duration_min: r.duration_min, distance_km: r.distance_km, delay_min: r.delay_min,
      round_trip: mode === 'multi' && roundTrip,
    });
  };

  const chosenRoute = chosen !== null ? result[chosen] : undefined;
  const steps = (() => {
    if (!chosenRoute || !origin) return [];
    const pts = pointsFor(chosen as number);
    if (chosenRoute.legs.length !== pts.length - 1) return [];
    let acc = 0;
    const clock = (min: number) => new Date(Date.now() + min * 60_000).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
    return pts.map((p, k) => {
      if (k > 0) acc += chosenRoute.legs[k - 1].duration_min;
      return {
        label: k === 0 ? 'Salida' : k === pts.length - 1 && (roundTrip || mode === 'single') ? (roundTrip && mode === 'multi' ? 'Regreso' : 'Destino') : `Parada ${k}`,
        place: p,
        leg: k > 0 ? chosenRoute.legs[k - 1] : null,
        eta: k > 0 ? clock(acc) : null,
      };
    });
  })();

  return (
    <ModalShell title={mode === 'multi' ? 'Planear recorrido' : 'Buscar la mejor ruta'} onClose={onClose}>
      <div className="route-finder">
        <div className="mode-switch" role="tablist">
          <button type="button" className={`btn btn--outline ${mode === 'multi' ? 'active' : ''}`} onClick={() => switchMode('multi')}>
            Varios lugares (elige el mejor orden)
          </button>
          <button type="button" className={`btn btn--outline ${mode === 'single' ? 'active' : ''}`} onClick={() => switchMode('single')}>
            Un destino fijo
          </button>
        </div>

        <PlaceSearch label="Punto de salida" place={origin} onChange={setOrigin} initialQuery={origin?.label ?? ''} allowLocate />

        {mode === 'multi' ? (
          <>
            {places.map((s, i) => (
              <div key={s.key} className="route-stop">
                <div className="route-stop__search">
                  <PlaceSearch
                    label={`Lugar ${i + 1}`} place={s.place} onChange={(p) => setPlace(s.key, p)}
                    near={origin ?? undefined} initialQuery={i === 0 ? destination : ''} autoSearch={i === 0}
                  />
                </div>
                <div className="route-stop__actions">
                  <button type="button" className="icon-btn" onClick={() => movePlace(i, -1)} disabled={i === 0} aria-label="Subir lugar"><ArrowUp size={15} /></button>
                  <button type="button" className="icon-btn" onClick={() => movePlace(i, 1)} disabled={i === places.length - 1} aria-label="Bajar lugar"><ArrowDown size={15} /></button>
                  <button type="button" className="icon-btn" onClick={() => removePlace(s.key)} disabled={places.length <= 2} aria-label="Quitar lugar"><Trash2 size={15} /></button>
                </div>
              </div>
            ))}
            <div className="route-actions-row">
              <button type="button" className="btn btn--outline" onClick={addPlace} disabled={places.length >= MAX_PLACES}>
                <Plus size={15} /> Agregar lugar
              </button>
              <label className="check-inline">
                <input type="checkbox" checked={roundTrip} onChange={(e) => { setRoundTrip(e.target.checked); clearResult(); }} />
                Regresar al punto de salida
              </label>
            </div>
          </>
        ) : (
          <>
            {stops.map((s, i) => (
              <div key={s.key} className="route-stop">
                <div className="route-stop__search">
                  <PlaceSearch label={`Parada ${i + 1}`} place={s.place} onChange={(p) => setStop(s.key, p)} near={origin ?? undefined} />
                </div>
                <div className="route-stop__actions">
                  <button type="button" className="icon-btn" onClick={() => moveStop(i, -1)} disabled={i === 0} aria-label="Subir parada"><ArrowUp size={15} /></button>
                  <button type="button" className="icon-btn" onClick={() => moveStop(i, 1)} disabled={i === stops.length - 1} aria-label="Bajar parada"><ArrowDown size={15} /></button>
                  <button type="button" className="icon-btn" onClick={() => removeStop(s.key)} aria-label="Quitar parada"><Trash2 size={15} /></button>
                </div>
              </div>
            ))}
            <div>
              <button type="button" className="btn btn--outline" onClick={addStop} disabled={stops.length >= MAX_STOPS}>
                <Plus size={15} /> Agregar parada
              </button>
            </div>
            <PlaceSearch label="Destino" place={dest} onChange={changeDest} initialQuery={destination} autoSearch near={origin ?? undefined} />
          </>
        )}

        <button type="button" className="btn btn--primary" onClick={find} disabled={!canFind}>
          <RouteIcon size={16} /> {loading ? 'Calculando...' : mode === 'multi' ? 'Calcular mejor orden' : 'Buscar rutas'}
        </button>
        {mode === 'multi' && !placesReady && <small className="cell-sub">Elige al menos 2 lugares (con la lupa o Enter) para calcular el orden.</small>}
        {mode === 'single' && !stopsReady && <small className="cell-sub">Completa o quita las paradas vacías para buscar.</small>}

        {error && <div className="alert alert--error">{error}</div>}

        {trafficOk && (
          <div className="traffic-bar">
            <button
              type="button" className={`btn btn--outline traffic-toggle ${showTraffic ? 'active' : ''}`}
              onClick={() => setShowTraffic((v) => !v)} aria-pressed={showTraffic}
            >
              <TrafficCone size={15} /> {showTraffic ? 'Ocultar tráfico' : 'Ver tráfico en el mapa'}
            </button>
            {showTraffic && (
              <span className="traffic-legend" aria-label="Leyenda del tráfico">
                <i className="traffic-legend__bar" /> Fluido <span>→</span> Lento <span>→</span> Detenido
              </span>
            )}
          </div>
        )}

        <RouteMap
          origin={origin} destination={mapDest} stops={previewStops} routes={result}
          selected={selected} onSelect={setSelected} showTraffic={showTraffic}
        />

        {result.length > 0 && (
          <ul className="route-options">
            {result.map((r, i) => {
              const seq = mode === 'multi' ? plans[i].order.map((k) => placeList[k]) : [];
              return (
                <li key={i}>
                  <button type="button" className={`route-option ${i === selected ? 'active' : ''}`} onClick={() => setSelected(i)}>
                    <span className="route-option__name">{chosen === i ? '✓ ' : ''}{mode === 'multi' ? `Orden ${i + 1}` : result.length > 1 ? `Opción ${i + 1}` : 'Ruta'}</span>
                    <span className="route-option__stat"><Clock size={14} /> <b>{formatDuration(r.duration_min)}</b></span>
                    <span className="route-option__stat">{r.distance_km} km</span>
                    {r.traffic && (
                      <span className={`route-option__delay ${r.delay_min >= 10 ? 'heavy' : r.delay_min >= 3 ? 'mid' : 'free'}`}>
                        {r.delay_min >= 3 ? `+${r.delay_min} min por tráfico` : 'Sin demoras'}
                      </span>
                    )}
                    <span className="route-option__tags">
                      {r.fastest && result.length > 1 && <Badge tone="success">Más rápida</Badge>}
                      {r.shortest && <Badge tone="info">Más corta</Badge>}
                      {mode === 'multi' && plans[i].mine && <Badge tone="neutral">Tu orden</Badge>}
                    </span>
                    {mode === 'multi' && (
                      <span className="route-option__order">{namesFor(seq, roundTrip).join(' → ')}</span>
                    )}
                  </button>
                  {i === selected && (
                    <div className="route-choose">
                      {chosen === i ? (
                        <>
                          <Badge tone="success"><Check size={12} /> Seleccionada</Badge>
                          <button type="button" className="btn btn--ghost" onClick={() => choose(null)}>Quitar selección</button>
                        </>
                      ) : (
                        <button type="button" className="btn btn--primary" onClick={() => choose(i)}>
                          <Check size={15} /> Seleccionar esta ruta
                        </button>
                      )}
                    </div>
                  )}
                  {i === selected && mode === 'multi' && r.legs.length === seq.length + 1 && (
                    <ol className="route-legs">
                      {r.legs.map((leg, k) => {
                        const names = namesFor(seq, roundTrip);
                        return (
                          <li key={k}>{names[k]} → {names[k + 1]}: <b>{formatDuration(leg.duration_min)}</b> · {leg.distance_km} km</li>
                        );
                      })}
                    </ol>
                  )}
                  {i === selected && mode === 'single' && stops.length > 0 && r.legs.length === singleNames.length - 1 && (
                    <ol className="route-legs">
                      {r.legs.map((leg, k) => (
                        <li key={k}>{singleNames[k]} → {singleNames[k + 1]}: <b>{formatDuration(leg.duration_min)}</b> · {leg.distance_km} km</li>
                      ))}
                    </ol>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {chosenRoute && steps.length > 0 && (
          <div className="panel route-chosen">
            <h4>Ruta seleccionada: orden a seguir</h4>
            <ol className="route-steps">
              {steps.map((s, k) => (
                <li key={k}>
                  <span className="route-steps__dot">{k + 1}</span>
                  <div>
                    <b>{s.label}</b>: {s.place.label}
                    {s.leg && s.eta && (
                      <div className="cell-sub">{formatDuration(s.leg.duration_min)} · {s.leg.distance_km} km desde el punto anterior · llegarías ~{s.eta} saliendo ahora</div>
                    )}
                  </div>
                </li>
              ))}
            </ol>
            {onSelect && <p className="cell-sub">Esta ruta quedó guardada en la orden. Recuerda pulsar <b>Guardar</b> en la orden.</p>}
            <p className="cell-sub">
              Total: <b>{formatDuration(chosenRoute.duration_min)}</b> · {chosenRoute.distance_km} km
              {chosenRoute.traffic && chosenRoute.delay_min >= 3 ? ` · incluye ${chosenRoute.delay_min} min por tráfico` : ''}
            </p>
          </div>
        )}

        {mode === 'multi' && plans.length > 1 && (
          <p className="cell-sub">Se muestran los mejores órdenes y también el que pusiste tú ("Tu orden"). Con las flechas de cada lugar puedes probar otro orden y volver a calcular.</p>
        )}
        {mode === 'single' && stops.length > 0 && routes.length > 0 && (
          <p className="cell-sub">Con paradas se muestra una sola ruta, en el orden que indicas. Usa las flechas para reordenarlas.</p>
        )}

        {result.length > 0 && result[0].traffic ? (
          <p className="cell-sub">Tiempos con el tráfico de este momento (saliendo ahora). Mapa © OpenStreetMap · rutas y tráfico © TomTom.</p>
        ) : (
          <p className="cell-sub">
            {result.length > 0 && trafficOk ? 'El tráfico en vivo no respondió; se muestran tiempos estimados sin tráfico. ' : 'Tiempos estimados sin tráfico en vivo. '}
            Mapa © OpenStreetMap · rutas por OpenRouteService.
          </p>
        )}
      </div>
    </ModalShell>
  );
}
