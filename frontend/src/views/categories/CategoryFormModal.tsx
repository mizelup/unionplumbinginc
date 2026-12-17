import { useState, type FormEvent } from 'react';
import { Modal } from '../../components/ui/Modal';
import { categoriesApi } from '../../api/categoriesApi';
import { ApiError } from '../../api/httpClient';
import type { Category } from '../../types/category';

interface Props {
  category?: Category;
  onClose: () => void;
  onSaved: () => void;
}

export function CategoryFormModal({ category, onClose, onSaved }: Props) {
  const [name, setName] = useState(category?.name ?? '');
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors([]);
    setSubmitting(true);
    try {
      if (category) await categoriesApi.update(category.id, name);
      else await categoriesApi.create(name);
      onSaved();
    } catch (err) {
      if (err instanceof ApiError) setErrors([err.message, ...Object.values(err.errors ?? {}).flat()]);
      else setErrors(['Error inesperado']);
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={category ? 'Editar categoría' : 'Nueva categoría'}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" form="category-form" className="btn btn--primary" disabled={submitting}>
            {submitting ? 'Guardando...' : 'Guardar'}
          </button>
        </>
      }
    >
      <form id="category-form" onSubmit={onSubmit}>
        {errors.length > 0 && <div className="alert alert--error">{errors.map((m) => <p key={m}>{m}</p>)}</div>}
        <div className="field">
          <label htmlFor="cat-name">Nombre</label>
          <input id="cat-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required autoFocus />
        </div>
      </form>
    </Modal>
  );
}