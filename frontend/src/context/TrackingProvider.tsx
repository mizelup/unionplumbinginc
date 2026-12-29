import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { TrackingContext, type TrackingContextValue } from './TrackingContext';
import { trackingApi } from '../api/trackingApi';
import { ApiError } from '../api/httpClient';
import { SEND_EVERY_MS } from '../config/tracking';
import { useAuth } from '../hooks/useAuth';
import { useGeoTracking } from '../hooks/useGeoTracking';
import type { TruckShift } from '../types/tracking';

// Recuerda qué turno se inició en ESTE dispositivo, para continuarlo si se recarga la página
const DEVICE_KEY = 'union:turno';

// Pide el permiso del navegador antes de iniciar el turno. Solo falla si la persona lo niega
function askPermission() {
  return new Promise<void>((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('Este dispositivo no permite obtener la ubicación')); return; }
    navigator.geolocation.getCurrentPosition(
      () => resolve(),
      (e) => (e.code === e.PERMISSION_DENIED
        ? reject(new Error('No diste permiso para usar tu ubicación. Actívalo en el navegador e inténtalo de nuevo.'))
        : resolve()),
      { maximumAge: 60_000, timeout: 10_000 },
    );
  });
}

// Envía la ubicación del encargado SOLO mientras tenga un turno o viaje activo.
// Vive en AppLayout para que siga funcionando al cambiar de pantalla.
export function TrackingProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const isDriver = user?.role === 'truck_owner';

  const [trucks, setTrucks] = useState<TrackingContextValue['trucks']>([]);
  const [shift, setShift] = useState<TruckShift | null>(null);
  const [sharing, setSharing] = useState(false);
  const [lastSentAt, setLastSentAt] = useState<number | null>(null);
  const [sendError, setSendError] = useState('');

  const { position, error: gpsError } = useGeoTracking(sharing);
  const posRef = useRef(position);
  const shiftRef = useRef<TruckShift | null>(null);
  const sharingRef = useRef(false);
  const sendingRef = useRef(false);
  useEffect(() => { posRef.current = position; }, [position]);

  const apply = useCallback((next: TruckShift | null, share: boolean) => {
    shiftRef.current = next;
    sharingRef.current = share;
    setShift(next);
    setSharing(share);
    if (share && next?.kind === 'shift') localStorage.setItem(DEVICE_KEY, next.id);
    else localStorage.removeItem(DEVICE_KEY);
  }, []);

  // Al entrar: ¿quedó un turno abierto?
  useEffect(() => {
    if (!isDriver) return;
    let off = false;
    trackingApi.me().then(async (r) => {
      if (off) return;
      setTrucks(r.trucks);
      if (!r.shift || shiftRef.current) return;
      const startedHere = localStorage.getItem(DEVICE_KEY) === r.shift.id;
      apply(r.shift, startedHere && r.shift.kind === 'shift');
    }).catch(() => undefined); // sin conexión: la pantalla de rastreo muestra que no hay camiones
    return () => { off = true; };
  }, [isDriver, apply]);

  const send = useCallback(async () => {
    const p = posRef.current;
    const s = shiftRef.current;
    if (!p || !s || !sharingRef.current || sendingRef.current) return;
    sendingRef.current = true;
    try {
      await trackingApi.position(s.id, {
        lat: p.lat, lng: p.lng, accuracy: p.accuracy, ageSec: Math.max(0, (Date.now() - p.at) / 1000),
      });
      setLastSentAt(Date.now());
      setSendError('');
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        // lo cerró el administrador, venció o se inició otro en otro teléfono
        if (shiftRef.current?.id === s.id) apply(null, false);
        setSendError('Tu turno terminó. Ya no se comparte tu ubicación.');
      } else {
        setSendError('No se pudo enviar tu ubicación. Se intentará de nuevo.');
      }
    } finally {
      sendingRef.current = false;
    }
  }, [apply]);

  const hasPosition = !!position;
  useEffect(() => {
    if (!sharing || !hasPosition) return;
    void send();
    const timer = window.setInterval(() => void send(), SEND_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [sharing, hasPosition, send]);

  // El navegador deja de enviar si se apaga la pantalla: se mantiene encendida, y al volver se envía enseguida
  useEffect(() => {
    if (!sharing) return;
    let lock: WakeLockSentinel | null = null;
    let off = false;
    const keepOn = () => {
      if (document.visibilityState !== 'visible') return;
      void send();
      if (!('wakeLock' in navigator)) return;
      navigator.wakeLock.request('screen')
        .then((l) => { if (off) void l.release(); else lock = l; })
        .catch(() => undefined);
    };
    keepOn();
    document.addEventListener('visibilitychange', keepOn);
    return () => {
      off = true;
      document.removeEventListener('visibilitychange', keepOn);
      void lock?.release().catch(() => undefined);
    };
  }, [sharing, send]);

  const start = useCallback<TrackingContextValue['start']>(async (input) => {
    await askPermission();
    const next = await trackingApi.start({ ...input, consent: true });
    setSendError('');
    setLastSentAt(null);
    apply(next, true);
    return next;
  }, [apply]);

  const stop = useCallback(async (id?: string) => {
    const s = shiftRef.current;
    if (!s || (id && s.id !== id)) return;
    apply(s, false); // primero se deja de enviar, aunque no haya conexión
    try {
      await trackingApi.stop(s.id);
      if (shiftRef.current?.id === s.id) apply(null, false);
      setSendError('');
    } catch {
      setSendError('Ya no se envía tu ubicación, pero no se pudo avisar a la oficina. Vuelve a presionar "Terminar" cuando tengas conexión.');
    }
  }, [apply]);

  const problem = (sharing && gpsError) || sendError;
  const value = useMemo(
    () => ({ trucks, shift, sharing, lastSentAt, problem, start, stop }),
    [trucks, shift, sharing, lastSentAt, problem, start, stop],
  );

  return <TrackingContext.Provider value={value}>{children}</TrackingContext.Provider>;
}
