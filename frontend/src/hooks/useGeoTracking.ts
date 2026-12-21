import { useEffect, useState } from 'react';

export interface GeoPosition { lat: number; lng: number; accuracy: number }

// Sigue la ubicación del dispositivo mientras `active` sea true.
// El navegador solo da la ubicación en páginas seguras (https) o en localhost.
export function useGeoTracking(active: boolean) {
  const [position, setPosition] = useState<GeoPosition | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!active) return;
    if (!navigator.geolocation) { setError('Este dispositivo no permite obtener la ubicación'); return; }
    setError('');
    const id = navigator.geolocation.watchPosition(
      (pos) => setPosition({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      (err) => setError(
        err.code === err.PERMISSION_DENIED
          ? 'No hay permiso para usar tu ubicación. Actívalo en el navegador y vuelve a iniciar el viaje.'
          : 'No se pudo obtener tu ubicación. Revisa que el GPS esté activo.',
      ),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [active]);

  return { position: active ? position : null, error };
}
