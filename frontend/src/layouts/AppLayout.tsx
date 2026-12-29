import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { LogOut, Menu } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { Logo } from '../components/Logo';
import { navItems, type NavItem } from '../config/navigation';
import { roleLabels } from '../config/roles';
import { TrackingProvider } from '../context/TrackingProvider';
import { useTracking } from '../hooks/useTracking';
import { SharingBar } from '../components/tracking/SharingBar';

export default function AppLayout() {
  return (
    <TrackingProvider>
      <AppShell />
    </TrackingProvider>
  );
}

function AppShell() {
  const { user, logout } = useAuth();
  const { stop } = useTracking();
  const [open, setOpen] = useState(false);
  if (!user) return null;

  const items = navItems.filter((i) => i.roles.includes(user.role));

  const renderLinks = (list: NavItem[]) =>
    list.map(({ label, path, icon: Icon }) => (
      <NavLink
        key={path}
        to={path}
        end={path === '/'}
        className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
        onClick={() => setOpen(false)}
      >
        <Icon size={18} />
        {label}
      </NavLink>
    ));

  return (
    <div className="app-shell">
      {open && <div className="sidebar-overlay" onClick={() => setOpen(false)} />}

      <aside className={`sidebar ${open ? 'sidebar--open' : ''}`}>
        <div className="sidebar__company"><Logo /></div>

        <nav>
          <div className="nav-section">GENERAL</div>
          {renderLinks(items.filter((i) => i.section === 'general'))}
          <div className="nav-section">HERRAMIENTAS</div>
          {renderLinks(items.filter((i) => i.section === 'tools'))}
        </nav>

        <div className="sidebar__user">
          <div className="avatar">{user.name.charAt(0)}</div>
          <div className="sidebar__user-info">
            <strong>{user.name}</strong>
            <span>{roleLabels[user.role]}</span>
          </div>
          <button className="icon-btn" onClick={() => void stop().then(logout)} title="Cerrar sesión" aria-label="Cerrar sesión">
            <LogOut size={17} />
          </button>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <button className="icon-btn" onClick={() => setOpen(true)} aria-label="Abrir menú">
            <Menu size={20} />
          </button>
          <Logo className="topbar__logo" />
        </header>
        <SharingBar />
        <main className="page">
          <Outlet />
        </main>
      </div>
    </div>
  );
}