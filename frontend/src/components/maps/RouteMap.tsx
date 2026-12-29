import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { DEFAULT_CENTER, DEFAULT_ZOOM, TILE_ATTRIBUTION, TILE_URL } from '../../config/maps';
import { TRAFFIC_ATTRIBUTION, TRAFFIC_REFRESH_MS, TRAFFIC_TILE_URL } from '../../config/traffic';
import { geoApi } from '../../api/geoApi';
import type { Place, RouteOption } from '../../types/geo';
import type { MapTruck } from '../../types/tracking';

interface Props {
  origin: Place | null;
  destination: Place | null;
  stops?: Place[];
  routes: RouteOption[];
  selected: number;
  onSelect: (index: number) => void;
  showTraffic?: boolean;
  // modo viaje
  position?: { lat: number; lng: number; accuracy?: number } | null; // tu ubicación en vivo
  follow?: boolean;            // el mapa te sigue
  fit?: boolean;               // encuadrar la ruta al cambiar (se apaga mientras te sigue)
  onUserMove?: () => void;     // el usuario movió el mapa con el dedo/mouse
  // rastreo de camiones
  trucks?: MapTruck[];
  truckId?: string | null;     // camión que sigue el mapa
  onTruck?: (id: string) => void;
  trucksFitKey?: number;       // al cambiar, vuelve a encuadrar todos los camiones
}

// Mapa de OpenStreetMap con Leaflet. Se usan círculos y líneas (sin imágenes de marcadores),
// así no hay archivos extra que se rompan al compilar.
export function RouteMap({
  origin, destination, stops = [], routes, selected, onSelect, showTraffic = false,
  position = null, follow = false, fit = true, onUserMove,
  trucks, truckId = null, onTruck, trucksFitKey = 0,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const me = useRef<L.LayerGroup | null>(null);
  const fleet = useRef<L.LayerGroup | null>(null);
  const fittedKey = useRef<number | null>(null);
  const zoomed = useRef(false);
  const moveCb = useRef(onUserMove);
  moveCb.current = onUserMove;

  // Crear el mapa una sola vez
  useEffect(() => {
    if (!box.current) return;
    const m = L.map(box.current, { zoomControl: true }).setView(DEFAULT_CENTER, DEFAULT_ZOOM);
    L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: 19 }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    me.current = L.layerGroup().addTo(m);
    fleet.current = L.layerGroup().addTo(m);
    fittedKey.current = null;
    m.on('dragstart', () => moveCb.current?.());
    map.current = m;

    // dentro de un modal el tamaño final llega después: se recalcula cuando cambie
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(box.current);
    return () => { ro.disconnect(); m.remove(); map.current = null; layer.current = null; me.current = null; fleet.current = null; };
  }, []);

  // Capa de tráfico en vivo (se enciende y apaga sin tocar lo demás)
  useEffect(() => {
    const m = map.current;
    if (!m || !showTraffic) return;

    const traffic = L.tileLayer(TRAFFIC_TILE_URL, {
      attribution: TRAFFIC_ATTRIBUTION, maxZoom: 19, opacity: 0.85, zIndex: 5,
    }).addTo(m);

    // La sesión dura 15 min y las imágenes no pueden renovarla solas: si fallan,
    // una llamada normal a la API la renueva y se vuelve a dibujar (máximo cada 30 s).
    let lastTry = 0;
    traffic.on('tileerror', () => {
      if (Date.now() - lastTry < 30_000) return;
      lastTry = Date.now();
      geoApi.capabilities().then(() => traffic.redraw()).catch(() => undefined);
    });

    const timer = window.setInterval(() => traffic.redraw(), TRAFFIC_REFRESH_MS);
    return () => { window.clearInterval(timer); traffic.off(); m.removeLayer(traffic); };
  }, [showTraffic]);

  // Dibujar puntos y rutas
  useEffect(() => {
    const m = map.current;
    const g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    const bounds: L.LatLngExpression[] = [];

    // las no seleccionadas primero para que la elegida quede encima
    routes.forEach((r, i) => {
      if (i === selected) return;
      L.polyline(r.coordinates, { color: '#94a3b8', weight: 6, opacity: 0.85 }).on('click', () => onSelect(i)).addTo(g);
    });
    const current = routes[selected];
    if (current) {
      // borde blanco para que la ruta se distinga sobre los colores del tráfico
      L.polyline(current.coordinates, { color: '#fff', weight: 11, opacity: 0.95 }).addTo(g);
      L.polyline(current.coordinates, { color: '#2563eb', weight: 6, opacity: 1 }).addTo(g);
      bounds.push(...current.coordinates);
    }

    const dot = (p: Place, color: string, text: string) => {
      const tip = document.createElement('span'); // como texto, nunca como HTML
      tip.textContent = `${text}: ${p.label}`;
      L.circleMarker([p.lat, p.lng], { radius: 9, color: '#fff', weight: 3, fillColor: color, fillOpacity: 1 })
        .bindTooltip(tip)
        .addTo(g);
      bounds.push([p.lat, p.lng]);
    };
    if (origin) dot(origin, '#16a34a', 'Salida');
    stops.forEach((p, i) => dot(p, '#f59e0b', `Parada ${i + 1}`));
    if (destination) dot(destination, '#dc2626', 'Destino');

    if (!fit) return;
    if (bounds.length === 1) m.setView(bounds[0], 15);
    else if (bounds.length > 1) m.fitBounds(L.latLngBounds(bounds), { padding: [30, 30] });
  }, [origin, destination, stops, routes, selected, onSelect, fit]);

  // Tu ubicación en vivo (punto azul con el margen de error) y seguimiento
  useEffect(() => {
    const m = map.current;
    const g = me.current;
    if (!m || !g) return;
    g.clearLayers();
    if (!position) return;
    const at: L.LatLngExpression = [position.lat, position.lng];
    if (position.accuracy && position.accuracy < 500) {
      L.circle(at, { radius: position.accuracy, color: '#2563eb', weight: 1, fillColor: '#2563eb', fillOpacity: 0.12 }).addTo(g);
    }
    L.circleMarker(at, { radius: 9, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }).bindTooltip('Tú').addTo(g);
    if (follow) {
      if (!zoomed.current) { m.setView(at, 16); zoomed.current = true; }
      else m.panTo(at, { animate: true });
    }
  }, [position, follow]);

  useEffect(() => { if (!follow) zoomed.current = false; }, [follow]);

  // Camiones en vivo: un círculo con su número (gris si perdió la señal)
  useEffect(() => {
    const m = map.current;
    const g = fleet.current;
    if (!m || !g || !trucks) return;
    g.clearLayers();
    trucks.forEach((t) => {
      const pin = document.createElement('div');
      pin.className = `truck-pin ${t.online ? '' : 'truck-pin--off'} ${t.id === truckId ? 'truck-pin--active' : ''}`;
      pin.textContent = String(t.number);
      const name = document.createElement('span'); // como texto, nunca como HTML
      name.textContent = t.label;
      L.marker([t.lat, t.lng], { icon: L.divIcon({ html: pin, className: '', iconSize: [34, 34] }), title: t.label })
        .bindTooltip(name, { direction: 'top', offset: [0, -18] })
        .on('click', () => onTruck?.(t.id))
        .addTo(g);
    });
  }, [trucks, truckId, onTruck]);

  // Encuadrar todos la primera vez (y con "Ver todos")
  useEffect(() => {
    const m = map.current;
    if (!m || !trucks?.length || fittedKey.current === trucksFitKey) return;
    fittedKey.current = trucksFitKey;
    m.fitBounds(L.latLngBounds(trucks.map((t): [number, number] => [t.lat, t.lng])), { padding: [50, 50], maxZoom: 15 });
  }, [trucks, trucksFitKey]);

  // Seguir al camión elegido
  const chosen = trucks?.find((t) => t.id === truckId);
  const chosenLat = chosen?.lat;
  const chosenLng = chosen?.lng;
  useEffect(() => {
    const m = map.current;
    if (!m || chosenLat === undefined || chosenLng === undefined) return;
    m.setView([chosenLat, chosenLng], Math.max(m.getZoom(), 14), { animate: true });
  }, [truckId, chosenLat, chosenLng]);

  return <div ref={box} className="route-map" />;
}
