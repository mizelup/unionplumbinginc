import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { DEFAULT_CENTER, DEFAULT_ZOOM, TILE_ATTRIBUTION, TILE_URL } from '../../config/maps';
import { TRAFFIC_ATTRIBUTION, TRAFFIC_REFRESH_MS, TRAFFIC_TILE_URL } from '../../config/traffic';
import { geoApi } from '../../api/geoApi';
import type { Place, RouteOption } from '../../types/geo';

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
}

// Mapa de OpenStreetMap con Leaflet. Se usan círculos y líneas (sin imágenes de marcadores),
// así no hay archivos extra que se rompan al compilar.
export function RouteMap({
  origin, destination, stops = [], routes, selected, onSelect, showTraffic = false,
  position = null, follow = false, fit = true, onUserMove,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const me = useRef<L.LayerGroup | null>(null);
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
    m.on('dragstart', () => moveCb.current?.());
    map.current = m;

    // dentro de un modal el tamaño final llega después: se recalcula cuando cambie
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(box.current);
    return () => { ro.disconnect(); m.remove(); map.current = null; layer.current = null; me.current = null; };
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
      L.circleMarker([p.lat, p.lng], { radius: 9, color: '#fff', weight: 3, fillColor: color, fillOpacity: 1 })
        .bindTooltip(`${text}: ${p.label}`)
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

  return <div ref={box} className="route-map" />;
}
