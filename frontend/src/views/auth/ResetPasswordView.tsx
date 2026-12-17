import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { authApi } from '../../api/authApi';
import { ApiError } from '../../api/httpClient';
import { PasswordInput } from '../../components/ui/PasswordInput';

export default function ResetPasswordView() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [details, setDetails] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  if (!token) {
    return (
      <>
        <h2>Enlace inválido</h2>
        <p className="auth-subtitle">Solicita un nuevo enlace de recuperación.</p>
        <p className="form-link"><Link to="/forgot-password">Recuperar contraseña</Link></p>
      </>
    );
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setDetails([]);
    if (password !== confirm) return setError('Las contraseñas no coinciden');
    setSubmitting(true);
    try {
      await authApi.resetPassword(token, password);
      navigate('/login', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setDetails(err.errors?.password ?? []);
      } else setError('Error inesperado');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <h2>Nueva contraseña</h2>
      <p className="auth-subtitle">Elige una contraseña segura para tu cuenta.</p>
      <form onSubmit={onSubmit}>
        <div className="field">
          <label htmlFor="password">Nueva contraseña</label>
          <PasswordInput id="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required />
          <small>Mínimo 10 caracteres, con mayúscula, minúscula, número y símbolo.</small>
        </div>
        <div className="field">
          <label htmlFor="confirm">Confirmar contraseña</label>
          <PasswordInput id="confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
        </div>
        {error && <p className="form-error">{error}</p>}
        {details.map((d) => <p key={d} className="form-error">{d}</p>)}
        <button className="btn btn--primary" disabled={submitting}>
          {submitting ? 'Guardando...' : 'Guardar contraseña'}
        </button>
      </form>
    </>
  );
}


