import { useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { areaName, hasExperience, requiredSpecialties } from '../../config/groupMatching';
import type { WorkGroup } from '../../types/group';
import type { PlumbingType, ServiceType } from '../../types/workOrder';
import { ModalShell } from './ModalShell';

interface Props {
  groups: WorkGroup[] | null | undefined;
  value: string;
  onChange: (groupId: string) => void;
  serviceType: ServiceType;
  plumbingType?: PlumbingType | '' | null;
  emptyLabel: string;
  disabled?: boolean;
}

export function GroupSelect({ groups, value, onChange, serviceType, plumbingType, emptyLabel, disabled }: Props) {
  const [showOthers, setShowOthers] = useState(false);
  const [pending, setPending] = useState<WorkGroup | null>(null);

  const required = requiredSpecialties(serviceType, plumbingType);
  const area = areaName(serviceType, plumbingType);
  const filtering = required.length > 0;

  const list = groups ?? [];
  const experienced = filtering ? list.filter((g) => hasExperience(g, required)) : list;
  const others = filtering ? list.filter((g) => !hasExperience(g, required)) : [];
  // el grupo ya asignado siempre se ve, aunque no tenga experiencia
  const visibleOthers = showOthers ? others : others.filter((g) => g.id === value);
  const current = list.find((g) => g.id === value);
  const currentLacks = filtering && !!current && !hasExperience(current, required);

  const handle = (id: string) => {
    const lacking = others.find((g) => g.id === id);
    if (lacking) setPending(lacking); // pide confirmación antes de asignar
    else onChange(id);
  };

  const option = (g: WorkGroup) => <option key={g.id} value={g.id}>{g.name}</option>;

  return (
    <>
      <select value={value} disabled={disabled} onChange={(e) => handle(e.target.value)}>
        <option value="">{emptyLabel}</option>
        {filtering ? (
          <>
            {experienced.length > 0 && <optgroup label={`Con experiencia en ${area}`}>{experienced.map(option)}</optgroup>}
            {visibleOthers.length > 0 && <optgroup label={`Sin experiencia en ${area}`}>{visibleOthers.map(option)}</optgroup>}
          </>
        ) : experienced.map(option)}
      </select>

      {filtering ? (
        <>
          {experienced.length === 0 && (
            <p className="cell-sub" style={{ margin: '0.5rem 0 0' }}>
              Ningún grupo tiene un integrante con experiencia en {area}.
            </p>
          )}
          {others.length > 0 && (
            <label className="group-select__toggle">
              <input type="checkbox" checked={showOthers} onChange={(e) => setShowOthers(e.target.checked)} />
              Mostrar grupos sin experiencia en {area}
            </label>
          )}
          {currentLacks && (
            <p className="group-select__warn">
              <TriangleAlert size={15} /> El grupo asignado no tiene experiencia en {area}.
            </p>
          )}
        </>
      ) : (
        <p className="cell-sub" style={{ margin: '0.5rem 0 0' }}>
          Este servicio no tiene una especialidad asociada: se muestran todos los grupos.
        </p>
      )}

      {pending && (
        <ModalShell title="Grupo sin experiencia" onClose={() => setPending(null)}>
          <p style={{ marginTop: 0 }}>
            Se le asignará esta orden a <strong>{pending.name}</strong>, un grupo <strong>sin experiencia en {area}</strong>.
            ¿Quieres continuar?
          </p>
          <div className="form-actions">
            <button type="button" className="btn btn--ghost" onClick={() => setPending(null)}>Cancelar</button>
            <button type="button" className="btn btn--primary" onClick={() => { onChange(pending.id); setPending(null); }}>
              Asignar de todos modos
            </button>
          </div>
        </ModalShell>
      )}
    </>
  );
}