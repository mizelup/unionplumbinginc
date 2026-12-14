import { Outlet } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { env } from '../config/env';

export default function AuthLayout() {
  return (
    <div className="auth-shell">
      <section className="auth-hero">
        <div className="auth-hero__logo"><Logo /></div>
        <div>
          <h1>Bienvenido a<br />{env.APP_NAME}</h1>
          <p>Controla tu inventario, órdenes de trabajo, camiones y facturación desde un solo lugar.</p>
        </div>
        <small>© {new Date().getFullYear()} {env.APP_NAME}. Todos los derechos reservados.</small>
      </section>

      <section className="auth-panel">
        <div className="auth-panel__inner">
          <Logo className="auth-brand-logo" />
          <Outlet />
        </div>
      </section>
    </div>
  );
}