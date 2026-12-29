import { env } from '../config/env';
import { AppError } from '../utils/AppError';
import type { GeocodeQuery, OptimizeBody, RouteBody } from '../validators/geoValidators';

// Las claves (TomTom y OpenRouteService) viven solo en el .env del backend:
// el navegador nunca las ve, todo pasa por aquí.
//  - Rutas: TomTom (con tráfico en vivo). Si no está configurado o falla, se usa OpenRouteService (sin tráfico).
//  - Búsqueda de direcciones: OpenRouteService (Pelias).
const TIMEOUT_MS = 12_000;
const FAR_MSG = 'Esos puntos están demasiado lejos o no se conectan por carretera (¿uno está en otro país?). Revisa las direcciones.';
const MAX_POINTS = 3000; // para no mandar rutas larguísimas al navegador

type LatLng = [number, number];

interface RouteResult {
  distance_km: number;
  duration_min: number;       // con tráfico si traffic = true
  delay_min: number;          // minutos extra por tráfico (0 si no hay)
  free_flow_min: number | null; // tiempo sin tráfico (solo con TomTom)
  traffic: boolean;
  legs: { distance_km: number; duration_min: number }[];
  coordinates: LatLng[];
  instructions?: { offset_m: number; text: string; street?: string; maneuver?: string; point: LatLng }[];
}

// ---------------------------------------------------------------- OpenRouteService
interface OrsGeocode {
  features?: { geometry: { coordinates: [number, number] }; properties: { label?: string; name?: string } }[];
}
interface OrsRoutes {
  features?: {
    geometry: { coordinates: [number, number][] };
    properties: {
      summary: { distance: number; duration: number };
      segments?: { // un tramo por cada parada
        distance: number;
        duration: number;
        steps?: { distance: number; instruction: string; name?: string; way_points: [number, number] }[]; // solo si se piden indicaciones
      }[];
    };
  }[];
}

async function ors<T>(base: string, path: string, init: RequestInit = {}, notFound = 'No se encontró lo que buscabas'): Promise<T> {
  if (!env.ORS_API_KEY) throw new AppError('El servicio de mapas no está configurado', 503);

  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      ...init,
      headers: {
        Authorization: env.ORS_API_KEY, // en header y no en la URL, para que no quede en logs
        Accept: 'application/json, application/geo+json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new AppError('No se pudo conectar con el servicio de mapas', 502);
  }

  if (res.ok) return (await res.json()) as T;

  const errText = await res.text().catch(() => '');
  console.error(`[mapas] ${init.method ?? 'GET'} ${path.split('?')[0]} -> ${res.status}`, errText.slice(0, 300));

  if (res.status === 401 || res.status === 403) throw new AppError('El servicio de mapas rechazó la clave configurada', 502);
  if (res.status === 429) throw new AppError('Se alcanzó el límite diario del servicio de mapas. Intenta más tarde.', 429);
  if (res.status === 404) throw new AppError(notFound, 404);
  if (res.status === 400) {
    let code: number | undefined;
    try { code = (JSON.parse(errText) as { error?: { code?: number } }).error?.code; } catch { /* sin detalle */ }
    if (code === 2004) throw new AppError(FAR_MSG, 400);
    if (code === 2010) throw new AppError('Uno de los puntos no está cerca de una carretera. Elige una dirección más exacta.', 400);
    throw new AppError('No se pudo procesar esa búsqueda con esos datos', 400);
  }
  throw new AppError('El servicio de mapas no está disponible', 502);
}

const round = (n: number) => Math.round(n * 1e5) / 1e5;
const km = (m: number) => Math.round((m / 1000) * 10) / 10;
const min = (s: number) => Math.round(s / 60);

// Indicaciones giro a giro, con la misma forma que las de TomTom
function orsInstructions(f: NonNullable<OrsRoutes['features']>[number]) {
  const line = f.geometry.coordinates;
  let offset = 0; // metros desde la salida, seguidos entre un tramo y el siguiente
  return (f.properties.segments ?? []).flatMap((s) => s.steps ?? []).map((s) => {
    const [x, y] = line[s.way_points[0]] ?? line[0];
    const item = {
      offset_m: Math.round(offset),
      text: s.instruction.replace(/^Camina /, 'Avanza '), // su traducción está pensada para ir a pie
      street: s.name && s.name !== '-' ? s.name : undefined, // "-" = calle sin nombre
      point: [round(y), round(x)] as LatLng,
    };
    offset += s.distance;
    return item;
  });
}

async function orsRoutes({ from, to, stops, guidance }: RouteBody): Promise<RouteResult[]> {
  const coordinates = [from, ...stops, to].map((p) => [p.lng, p.lat]);
  const call = (body: object) =>
    ors<OrsRoutes>(
      env.ORS_BASE_URL,
      '/v2/directions/driving-car/geojson',
      { method: 'POST', body: JSON.stringify({ coordinates, instructions: false, ...body }) },
      'No se encontró una ruta entre esos puntos',
    );

  let data: OrsRoutes;
  if (guidance) {
    data = await call({ instructions: true, language: 'es' }); // modo viaje: una sola ruta
  } else if (stops.length > 0) {
    data = await call({});
  } else {
    try {
      data = await call({ alternative_routes: { target_count: 3, share_factor: 0.6, weight_factor: 1.6 } });
    } catch (e) {
      if (e instanceof AppError && e.statusCode === 400) data = await call({});
      else throw e;
    }
  }

  return (data.features ?? []).map((f) => ({
    distance_km: km(f.properties.summary.distance),
    duration_min: min(f.properties.summary.duration),
    delay_min: 0,
    free_flow_min: null,
    traffic: false,
    legs: (f.properties.segments ?? []).map((s) => ({ distance_km: km(s.distance), duration_min: min(s.duration) })),
    coordinates: f.geometry.coordinates.map(([x, y]) => [round(y), round(x)] as LatLng),
    instructions: guidance ? orsInstructions(f) : undefined,
  }));
}

// ---------------------------------------------------------------- TomTom (tráfico en vivo)
interface TtRoutes {
  routes?: {
    summary: {
      lengthInMeters: number;
      travelTimeInSeconds: number;
      trafficDelayInSeconds?: number;
      noTrafficTravelTimeInSeconds?: number;
    };
    legs: {
      summary: { lengthInMeters: number; travelTimeInSeconds: number };
      points: { latitude: number; longitude: number }[];
    }[];
    guidance?: {
      instructions?: {
        routeOffsetInMeters: number;
        message?: string;
        street?: string;
        maneuver?: string;
        point: { latitude: number; longitude: number };
      }[];
    };
  }[];
}

class TomTomError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function tomtomCall({ from, to, stops }: RouteBody, alternatives: boolean, language?: string): Promise<TtRoutes> {
  const locations = [from, ...stops, to].map((p) => `${p.lat},${p.lng}`).join(':');
  const q = new URLSearchParams({
    key: env.TOMTOM_API_KEY as string,
    traffic: 'true',
    departAt: 'now', // tráfico de este momento
    travelMode: 'car',
    routeType: 'fastest',
    routeRepresentation: 'polyline',
    computeTravelTimeFor: 'all',
  });
  if (alternatives) q.set('maxAlternatives', '2');
  if (language) { q.set('instructionsType', 'text'); q.set('language', language); }

  let res: Response;
  try {
    res = await fetch(`https://api.tomtom.com/routing/1/calculateRoute/${locations}/json?${q}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new TomTomError(0, 'sin conexión');
  }
  if (!res.ok) {
    // nunca se imprime la URL (lleva la clave)
    const text = await res.text().catch(() => '');
    console.error(`[trafico] ruta -> ${res.status}`, text.slice(0, 200));
    let code = 'error';
    try { code = (JSON.parse(text) as { detailedError?: { code?: string } }).detailedError?.code ?? 'error'; } catch { /* sin detalle */ }
    throw new TomTomError(res.status, code);
  }
  return (await res.json()) as TtRoutes;
}

function thin(points: LatLng[]): LatLng[] {
  if (points.length <= MAX_POINTS) return points;
  const step = Math.ceil(points.length / MAX_POINTS);
  const out = points.filter((_, i) => i % step === 0);
  const last = points[points.length - 1];
  if (out[out.length - 1] !== last) out.push(last);
  return out;
}

async function tomtomRoutes(body: RouteBody): Promise<RouteResult[]> {
  let data: TtRoutes;
  if (body.guidance) {
    // modo viaje: una sola ruta con indicaciones en español (si el idioma no existe, en inglés)
    try {
      data = await tomtomCall(body, false, 'es-MX');
    } catch (e) {
      if (e instanceof TomTomError && e.status === 400) data = await tomtomCall(body, false, 'en-US');
      else throw e;
    }
  } else {
    try {
      // con paradas no hay alternativas: una sola ruta, en el orden indicado
      data = await tomtomCall(body, body.stops.length === 0);
    } catch (e) {
      if (e instanceof TomTomError && e.status === 400 && body.stops.length === 0) data = await tomtomCall(body, false);
      else throw e;
    }
  }

  return (data.routes ?? []).map((r) => {
    const delay = r.summary.trafficDelayInSeconds ?? 0;
    const points: LatLng[] = [];
    r.legs.forEach((leg, i) => {
      leg.points.forEach((p, k) => {
        if (i > 0 && k === 0) return; // el primer punto de cada tramo repite el último del anterior
        points.push([round(p.latitude), round(p.longitude)]);
      });
    });
    return {
      distance_km: km(r.summary.lengthInMeters),
      duration_min: min(r.summary.travelTimeInSeconds),
      delay_min: min(delay),
      free_flow_min: r.summary.noTrafficTravelTimeInSeconds != null ? min(r.summary.noTrafficTravelTimeInSeconds) : null,
      traffic: true,
      legs: r.legs.map((l) => ({ distance_km: km(l.summary.lengthInMeters), duration_min: min(l.summary.travelTimeInSeconds) })),
      coordinates: thin(points),
      instructions: body.guidance
        ? (r.guidance?.instructions ?? [])
            .filter((i) => i.message)
            .map((i) => ({
              offset_m: i.routeOffsetInMeters,
              text: i.message as string,
              street: i.street,
              maneuver: i.maneuver,
              point: [round(i.point.latitude), round(i.point.longitude)] as LatLng,
            }))
        : undefined,
    };
  });
}

// ---------------------------------------------------------------- Matriz de tiempos (para elegir el orden)
type Pt = { lat: number; lng: number };

// Segundos de viaje entre cada par de puntos. TomTom (con tráfico) y, si falla, OpenRouteService.
async function tomtomMatrix(pts: Pt[]): Promise<number[][]> {
  const list = pts.map((p) => ({ point: { latitude: p.lat, longitude: p.lng } }));
  let res: Response;
  try {
    res = await fetch(`https://api.tomtom.com/routing/matrix/2?key=${encodeURIComponent(env.TOMTOM_API_KEY as string)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ origins: list, destinations: list, options: { departAt: 'now', routeType: 'fastest', traffic: 'live', travelMode: 'car' } }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new TomTomError(0, 'sin conexión');
  }
  if (!res.ok) {
    console.error(`[trafico] matriz -> ${res.status}`, (await res.text().catch(() => '')).slice(0, 200));
    throw new TomTomError(res.status, 'error');
  }
  const json = (await res.json()) as { data?: { originIndex: number; destinationIndex: number; routeSummary?: { travelTimeInSeconds: number } }[] };
  const n = pts.length;
  const out = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : NaN)));
  for (const c of json.data ?? []) {
    if (c.routeSummary) out[c.originIndex][c.destinationIndex] = c.routeSummary.travelTimeInSeconds;
  }
  if (out.some((row) => row.some((v) => Number.isNaN(v)))) throw new TomTomError(0, 'matriz incompleta');
  return out;
}

async function orsMatrix(pts: Pt[]): Promise<number[][]> {
  const data = await ors<{ durations?: (number | null)[][] }>(
    env.ORS_BASE_URL,
    '/v2/matrix/driving-car',
    { method: 'POST', body: JSON.stringify({ locations: pts.map((p) => [p.lng, p.lat]), metrics: ['duration'] }) },
    'No se pudo calcular el orden entre esos lugares',
  );
  const d = data.durations;
  if (!d || d.some((row) => row.some((v) => v == null))) throw new AppError('Alguno de los lugares no se puede alcanzar por carretera', 404);
  return d as number[][];
}

async function timeMatrix(pts: Pt[]): Promise<number[][]> {
  if (env.TOMTOM_API_KEY) {
    try { return await tomtomMatrix(pts); } catch { /* se sigue con OpenRouteService */ }
  }
  return orsMatrix(pts);
}

// Prueba todos los órdenes posibles (hasta 8 lugares = 40,320) y devuelve los mejores
function bestOrders(m: number[][], n: number, roundTrip: boolean, keep: number): number[][] {
  const scored: { order: number[]; cost: number }[] = [];
  const used = new Array<boolean>(n).fill(false);
  const cur: number[] = [];

  const walk = (last: number, cost: number) => {
    if (cur.length === n) {
      scored.push({ order: [...cur], cost: cost + (roundTrip ? m[last][0] : 0) });
      return;
    }
    for (let i = 0; i < n; i++) {
      if (used[i]) continue;
      used[i] = true; cur.push(i);
      walk(i + 1, cost + m[last][i + 1]); // punto 0 = salida; los lugares son 1..n
      cur.pop(); used[i] = false;
    }
  };
  walk(0, 0);

  scored.sort((a, b) => a.cost - b.cost);
  return scored.slice(0, keep).map((s) => s.order);
}

async function firstRoute(body: RouteBody): Promise<RouteResult> {
  let routes: RouteResult[] = [];
  if (env.TOMTOM_API_KEY) {
    try {
      routes = await tomtomRoutes(body);
    } catch (e) {
      if (e instanceof TomTomError && e.message === 'NO_ROUTE_FOUND') throw new AppError(FAR_MSG, 404);
      routes = [];
    }
  }
  if (routes.length === 0) routes = await orsRoutes(body);
  if (routes.length === 0) throw new AppError('No se encontró una ruta entre esos puntos', 404);
  return routes[0];
}

// ---------------------------------------------------------------- API pública del servicio
export const mapService = {
  trafficEnabled: () => !!env.TOMTOM_API_KEY,

  async geocode({ q, lat, lng }: GeocodeQuery) {
    const p = new URLSearchParams({ text: q, size: '5' });
    if (lat !== undefined && lng !== undefined) {
      p.set('focus.point.lat', String(lat));
      p.set('focus.point.lon', String(lng));
    }
    const data = await ors<OrsGeocode>(env.GEOCODE_BASE_URL, `/search?${p}`, {}, 'No se encontró esa dirección');
    return (data.features ?? []).map((f) => ({
      label: f.properties.label ?? f.properties.name ?? q,
      lat: f.geometry.coordinates[1],
      lng: f.geometry.coordinates[0],
    }));
  },

  async route(body: RouteBody) {
    let routes: RouteResult[] = [];

    if (env.TOMTOM_API_KEY) {
      try {
        routes = await tomtomRoutes(body);
      } catch (e) {
        // los puntos no se conectan por carretera: otro servicio tampoco los conectará
        if (e instanceof TomTomError && e.message === 'NO_ROUTE_FOUND') throw new AppError(FAR_MSG, 404);
        routes = []; // cuota agotada, clave mala o servicio caído: se sigue con OpenRouteService, sin tráfico
      }
    }
    if (routes.length === 0) routes = await orsRoutes(body);
    if (routes.length === 0) throw new AppError('No se encontró una ruta entre esos puntos', 404);

    routes.sort((a, b) => a.duration_min - b.duration_min);
    const shortest = Math.min(...routes.map((r) => r.distance_km));
    return routes.map((r, i) => ({ ...r, fastest: i === 0, shortest: routes.length > 1 && r.distance_km === shortest }));
  },
  // Dado un punto de salida y varios lugares a visitar, devuelve los mejores órdenes para recorrerlos
  async optimize({ from, places, roundTrip }: OptimizeBody) {
    const pts: Pt[] = [from, ...places];
    const matrix = await timeMatrix(pts);
    const orders = bestOrders(matrix, places.length, roundTrip, 5);

    // el orden en que el usuario puso los lugares siempre se calcula, para que pueda compararlo
    const mine = places.map((_, i) => i);
    const sameOrder = (a: number[], b: number[]) => a.every((v, i) => v === b[i]);
    if (!orders.some((o) => sameOrder(o, mine))) orders.push(mine);

    // La ruta real (con tráfico) de cada orden. Una por una: TomTom limita las consultas por segundo.
    const plans = [];
    for (const order of orders) {
      const seq = order.map((i) => places[i]);
      const body: RouteBody = roundTrip
        ? { from, stops: seq, to: from, guidance: false }
        : { from, stops: seq.slice(0, -1), to: seq[seq.length - 1], guidance: false };
      plans.push({ ...(await firstRoute(body)), order, mine: sameOrder(order, mine) });
    }

    plans.sort((a, b) => a.duration_min - b.duration_min);
    const shortest = Math.min(...plans.map((r) => r.distance_km));
    return plans.map((r, i) => ({ ...r, fastest: i === 0, shortest: plans.length > 1 && r.distance_km === shortest }));
  },
};
