import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { ApiError } from '../../api/httpClient';
import { PasswordInput } from '../../components/ui/PasswordInput';

export default function LoginView() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: { pathname: string } } | null)?.from?.pathname ?? '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error inesperado');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <h2>Bienvenido de nuevo</h2>
      <p className="auth-subtitle">Ingresa con tu correo y contraseña para continuar.</p>
      <form onSubmit={onSubmit}>
        <div className="field">
          <label htmlFor="email">Correo</label>
          <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </div>
        <div className="field">
          <label htmlFor="password">Contraseña</label>
<PasswordInput id="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </div>
        {error && <p className="form-error">{error}</p>}
        <button className="btn btn--primary" disabled={submitting}>
          {submitting ? 'Entrando...' : 'Iniciar sesión'}
        </button>
      </form>
      <p className="form-link">¿Olvidaste tu contraseña? <Link to="/forgot-password">Recupérala aquí</Link></p>
    </>
  );
}