import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { authApi } from '../../api/authApi';
import { ApiError } from '../../api/httpClient';

export default function ForgotPasswordView() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await authApi.forgotPassword(email);
      setMessage(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error inesperado');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <h2>Recuperar contraseña</h2>
      <p className="auth-subtitle">Te enviaremos un enlace a tu correo para crear una nueva contraseña.</p>
      {message ? (
        <p className="form-success">{message}</p>
      ) : (
        <form onSubmit={onSubmit}>
          <div className="field">
            <label htmlFor="email">Correo</label>
            <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </div>
          {error && <p className="form-error">{error}</p>}
          <button className="btn btn--primary" disabled={submitting}>
            {submitting ? 'Enviando...' : 'Enviar instrucciones'}
          </button>
        </form>
      )}
      <p className="form-link"><Link to="/login">← Volver al inicio de sesión</Link></p>
    </>
  );
}