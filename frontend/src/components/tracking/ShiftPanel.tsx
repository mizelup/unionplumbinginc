import { useState } from 'react';
import { Play, Square } from 'lucide-react';
import { useTracking } from '../../hooks/useTracking';
import { ShareConsent } from './ShareConsent';

const timeOf = (v: string | number) => new Date(v).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });

// Panel del encargado: iniciar y terminar su turno
export function ShiftPanel({ onChange }: { onChange: () => void }) {
  const { trucks, shift, sharing, lastSentAt, problem, start, stop } = useTracking();
  const [picked, setPicked] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const truckId = picked || trucks[0]?.id || '';

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      setAccepted(false);
      onChange();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error inesperado');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel">
      <h3 className="panel__title">Mi turno</h3>
      {(error || problem) && <div className="alert alert--error" style={{ margin: '0.8rem 0 0' }}>{error || problem}</div>}

      {shift ? (
        <div className="shift-active">
          <div>
            <b>Camión {shift.truck_number}</b> · {shift.kind === 'trip' ? 'viaje' : 'turno'} desde las {timeOf(shift.started_at)}
            <div className="cell-sub">
              {sharing
                ? lastSentAt ? `Última ubicación enviada: ${timeOf(lastSentAt)}. Deja esta página abierta y la pantalla encendida.` : 'Buscando tu ubicación...'
                : 'Sigue abierto, pero este dispositivo no está enviando la ubicación.'}
            </div>
          </div>
          <button type="button" className="btn btn--outline" disabled={busy} onClick={() => void run(() => stop())}>
            <Square size={15} /> Terminar
          </button>
        </div>
      ) : trucks.length === 0 ? (
        <p className="cell-sub">No tienes un camión activo asignado. Pídele al administrador que te asigne uno.</p>
      ) : (
        <>
          <ShareConsent trucks={trucks} truckId={truckId} onTruck={setPicked} accepted={accepted} onAccepted={setAccepted} during="turno" />
          <button type="button" className="btn btn--primary" disabled={!accepted || busy} onClick={() => void run(() => start({ truckId, kind: 'shift' }))}>
            <Play size={15} /> {busy ? 'Iniciando...' : 'Iniciar turno'}
          </button>
        </>
      )}
    </section>
  );
}
