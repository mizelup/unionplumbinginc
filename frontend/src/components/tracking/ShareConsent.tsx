interface Props {
  trucks: { id: string; number: number }[];
  truckId: string;
  onTruck: (id: string) => void;
  accepted: boolean;
  onAccepted: (v: boolean) => void;
  during: 'turno' | 'viaje';
}

// Permiso del encargado (y qué camión lleva, si tiene varios). Nunca viene marcado
export function ShareConsent({ trucks, truckId, onTruck, accepted, onAccepted, during }: Props) {
  return (
    <div className="share-consent">
      {trucks.length > 1 && (
        <label className="share-consent__truck">
          Camión
          <select value={truckId} onChange={(e) => onTruck(e.target.value)}>
            {trucks.map((t) => <option key={t.id} value={t.id}>Camión {t.number}</option>)}
          </select>
        </label>
      )}
      <label className="check-inline">
        <input type="checkbox" checked={accepted} onChange={(e) => onAccepted(e.target.checked)} />
        Acepto compartir mi ubicación con la oficina durante este {during}
      </label>
      <p className="cell-sub">
        La ven el administrador y bodega. Solo se guarda la última ubicación y se borra al terminar el {during}. Puedes terminarlo cuando quieras.
      </p>
    </div>
  );
}
