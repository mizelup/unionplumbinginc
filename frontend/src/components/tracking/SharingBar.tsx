import { Square } from 'lucide-react';
import { useTracking } from '../../hooks/useTracking';

// Aviso fijo mientras se comparte la ubicación: el encargado siempre lo ve y puede terminarlo
export function SharingBar() {
  const { shift, sharing, problem, stop } = useTracking();
  if (!shift || !sharing) return null;
  return (
    <div className="sharing-bar" role="status">
      <span className="live-dot" />
      <span className="sharing-bar__text">
        <b>Compartiendo tu ubicación</b> · Camión {shift.truck_number} · {shift.kind === 'trip' ? 'viaje' : 'turno'}
        {problem && <small>{problem}</small>}
      </span>
      <button type="button" className="btn btn--outline" onClick={() => void stop()}><Square size={14} /> Terminar</button>
    </div>
  );
}
