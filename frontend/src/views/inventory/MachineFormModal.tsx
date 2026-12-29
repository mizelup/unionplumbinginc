import { useState, type FormEvent } from 'react';
import { Modal } from '../../components/ui/Modal';
import { machinesApi } from '../../api/machinesApi';
import { ApiError } from '../../api/httpClient';
import type { Machine, MachineStatus } from '../../types/machine';

interface Props { machine?: Machine; onClose: () => void; onSaved: (created: boolean) => void }

export function MachineFormModal({ machine, onClose, onSaved }: Props) {
  const [code, setCode] = useState(machine?.code ?? '');
  const [name, setName] = useState(machine?.name ?? '');
  const [serial, setSerial] = useState(machine?.serial ?? '');
  const [notes, setNotes] = useState(machine?.notes ?? '');
  const [status, setStatus] = useState<MachineStatus>(machine?.status ?? 'available');
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors([]);
    setBusy(true);
    const payload = { code: code.trim(), name: name.trim(), serial: serial.trim() || undefined, notes: notes.trim() || undefined, status };
    try {
      if (machine) await machinesApi.update(machine.id, payload);
      else await machinesApi.create(payload);
      onSaved(!machine);
    } catch (err) {
      setErrors(err instanceof ApiError ? [err.message, ...Object.values(err.errors ?? {}).flat()] : ['Error inesperado']);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={machine ? 'Editar máquina' : 'Nueva máquina'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" form="machine-form" className="btn btn--primary" disabled={busy}>
            {busy ? 'Guardando...' : machine ? 'Guardar cambios' : 'Crear máquina'}
          </button>
        </>
      }
    >
      <form id="machine-form" onSubmit={onSubmit}>
        {errors.length > 0 && <div className="alert alert--error">{errors.map((m) => <p key={m}>{m}</p>)}</div>}
        <div className="form-grid">
          <div className="field">
            <label htmlFor="m-code">Código</label>
            <input id="m-code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={40} placeholder="Ej. ROT-02" required />
          </div>
          <div className="field">
            <label htmlFor="m-name">Nombre</label>
            <input id="m-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={150} placeholder="Ej. Rotomartillo" required />
          </div>
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="m-serial">Serie (opcional)</label>
            <input id="m-serial" value={serial} onChange={(e) => setSerial(e.target.value)} maxLength={80} />
          </div>
          <div className="field">
            <label htmlFor="m-status">Estado</label>
            <select id="m-status" value={status} onChange={(e) => setStatus(e.target.value as MachineStatus)}>
              <option value="available">Disponible</option>
              <option value="maintenance">En mantenimiento</option>
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="m-notes">Notas (opcional)</label>
          <textarea id="m-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
        </div>
        <p className="cell-sub">"En uso" se calcula solo: aparece cuando la máquina va en una orden que ya salió en camión.</p>
      </form>
    </Modal>
  );
}
