import { useCallback, useState, type FormEvent } from 'react';
import { CalendarClock, ClipboardList, Mail, Phone, ShieldCheck, Truck, UsersRound, Wrench } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { PasswordInput } from '../../components/ui/PasswordInput';
import { StatCard } from '../../components/StatCard';
import { profileApi } from '../../api/profileApi';
import { ApiError } from '../../api/httpClient';
import { useAuth } from '../../hooks/useAuth';
import { useResource } from '../../hooks/useResource';
import { roleLabels } from '../../config/roles';
import { specialtyLabels } from '../../config/specialties';
import { formatDate, formatDateTime } from '../../utils/format';
import type { Profile } from '../../types/profile';

const errorList = (e: unknown) =>
  e instanceof ApiError ? [e.message, ...Object.values(e.errors ?? {}).flat()] : ['Error inesperado'];

export default function ProfileView() {
  const { user, setUser } = useAuth();
  const fetcher = useCallback(() => profileApi.get(), []);
  const { data, loading, error, reload } = useResource(fetcher);

  if (loading && !data) {
    return (
      <>
        <PageHeader title="Perfil" crumbs={[{ label: 'Perfil' }]} />
        <div className="skeleton" style={{ height: 220 }} />
      </>
    );
  }
  if (!data) {
    return (
      <>
        <PageHeader title="Perfil" crumbs={[{ label: 'Perfil' }]} />
        <div className="alert alert--error">{error || 'No se pudo cargar tu perfil'}</div>
      </>
    );
  }

  const p = data;
  const isTruckOwner = p.role === 'truck_owner';

  return (
    <>
      <PageHeader title="Perfil" subtitle="Tu información y la seguridad de tu cuenta" crumbs={[{ label: 'Perfil' }]} />

      <section className="panel profile-hero">
        <div className="profile-hero__avatar">{p.name.charAt(0).toUpperCase()}</div>
        <div className="profile-hero__info">
          <h2>{p.name}</h2>
          <div className="stack">
            <Badge tone="info">{roleLabels[p.role as keyof typeof roleLabels]}</Badge>
            {p.specialties.map((s: Profile['specialties'][number]) => <Badge key={s} tone="neutral">{specialtyLabels[s as keyof typeof specialtyLabels]}</Badge>)}
          </div>
          <div className="profile-hero__meta">
            <span><Mail size={15} /> {p.email}</span>
            <span><Phone size={15} /> {p.phone ?? 'Sin teléfono'}</span>
            <span><CalendarClock size={15} /> Miembro desde {formatDate(p.created_at)}</span>
            <span><ShieldCheck size={15} /> Último acceso: {p.last_login_at ? formatDateTime(p.last_login_at) : '—'}</span>
          </div>
        </div>
      </section>

      <div className="stats-grid" data-count={3} style={{ marginTop: '1.25rem' }}>
        {isTruckOwner ? (
          <>
            <StatCard label="Órdenes abiertas de mi grupo" value={p.stats.open_orders} icon={ClipboardList} tone="amber" to="/work-orders" />
            <StatCard label="Órdenes finalizadas" value={p.stats.finished_orders} icon={ClipboardList} tone="green" />
            <StatCard label="Camiones asignados" value={p.trucks.length} icon={Truck} tone="blue" to="/bodega" />
          </>
        ) : (
          <>
            <StatCard label="Órdenes que he creado" value={p.stats.created_orders} icon={ClipboardList} tone="blue" to="/work-orders" />
            <StatCard label="Sesiones activas" value={p.active_sessions} icon={ShieldCheck} tone="green" />
          </>
        )}
      </div>

      <div className="profile-grid">
        <PersonalForm
          profile={p}
          onSaved={(saved) => {
            if (user) setUser({ ...user, name: saved.name, phone: saved.phone });
            void reload();
          }}
        />
        <SecurityPanel sessions={p.active_sessions} onChanged={reload} />
      </div>

      {isTruckOwner && (
        <section className="panel" style={{ marginTop: '1.25rem' }}>
          <div className="panel__head">
            <div>
              <h3 className="panel__title"><UsersRound size={18} style={{ verticalAlign: '-3px' }} /> Mi grupo de trabajo</h3>
              <p className="panel__subtitle">Los grupos y los camiones los administra el administrador</p>
            </div>
          </div>

          {p.groups.length === 0 ? (
            <p className="cell-sub">Todavía no perteneces a ningún grupo.</p>
          ) : (
            <div className="profile-groups">
              {p.groups.map((g: Profile['groups'][number]) => (
                <div key={g.id} className="profile-group">
                  <div className="profile-group__head">
                    <b>{g.name}</b>
                    {g.is_leader && <Badge tone="success">Encargado</Badge>}
                  </div>
                  <div className="cell-sub">Encargado: {g.leader_name ?? '—'}</div>
                  <ul className="profile-group__members">
                    {g.members.map((m: { id: string; name: string }) => (
                      <li key={m.id}><Wrench size={13} /> {m.name}{m.id === p.id ? ' (tú)' : ''}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {p.trucks.length > 0 && (
            <div className="stack" style={{ marginTop: '1rem' }}>
              {p.trucks.map((t: Profile['trucks'][number]) => <Badge key={t.id} tone="neutral">Camión #{t.number}</Badge>)}
            </div>
          )}
        </section>
      )}
    </>
  );
}

function PersonalForm({ profile, onSaved }: { profile: Profile; onSaved: (p: Profile) => void }) {
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  const dirty = name.trim() !== profile.name || phone.trim() !== (profile.phone ?? '');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors([]);
    setNotice('');
    setSaving(true);
    try {
      const saved = await profileApi.update({ name, phone: phone.trim() || undefined });
      setNotice('Datos actualizados');
      onSaved(saved);
    } catch (err) {
      setErrors(errorList(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="panel">
      <div className="panel__head">
        <div>
          <h3 className="panel__title">Datos personales</h3>
          <p className="panel__subtitle">Para cambiar tu correo, rol o habilidades pídelo a un administrador</p>
        </div>
      </div>
      <form onSubmit={submit}>
        {errors.length > 0 && <div className="alert alert--error">{errors.map((m) => <p key={m}>{m}</p>)}</div>}
        {notice && <div className="alert alert--success">{notice}</div>}
        <div className="form-grid">
          <div className="field">
            <label htmlFor="pf-name">Nombre</label>
            <input id="pf-name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={100} />
          </div>
          <div className="field">
            <label htmlFor="pf-phone">Teléfono</label>
            <input id="pf-phone" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} />
          </div>
          <div className="field">
            <label htmlFor="pf-email">Correo</label>
            <input id="pf-email" value={profile.email} disabled />
          </div>
          <div className="field">
            <label htmlFor="pf-role">Rol</label>
            <input id="pf-role" value={roleLabels[profile.role]} disabled />
          </div>
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn--primary" disabled={saving || !dirty}>
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </section>
  );
}

function SecurityPanel({ sessions, onChanged }: { sessions: number; onChanged: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [closing, setClosing] = useState(false);

  const mismatch = confirm !== '' && confirm !== next;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors([]);
    setNotice('');
    if (next !== confirm) { setErrors(['Las contraseñas nuevas no coinciden']); return; }
    setSaving(true);
    try {
      const r = await profileApi.changePassword({ currentPassword: current, newPassword: next });
      setNotice(r.message);
      setCurrent(''); setNext(''); setConfirm('');
      onChanged();
    } catch (err) {
      setErrors(errorList(err));
    } finally {
      setSaving(false);
    }
  };

  const closeOthers = async () => {
    setClosing(true);
    setErrors([]);
    setNotice('');
    try {
      setNotice((await profileApi.revokeOtherSessions()).message);
      onChanged();
    } catch (err) {
      setErrors(errorList(err));
    } finally {
      setClosing(false);
    }
  };

  return (
    <section className="panel">
      <div className="panel__head">
        <div>
          <h3 className="panel__title">Seguridad</h3>
          <p className="panel__subtitle">Mínimo 10 caracteres con mayúscula, minúscula, número y símbolo</p>
        </div>
      </div>
      <form onSubmit={submit}>
        {errors.length > 0 && <div className="alert alert--error">{errors.map((m) => <p key={m}>{m}</p>)}</div>}
        {notice && <div className="alert alert--success">{notice}</div>}
        <div className="field">
          <label htmlFor="pw-current">Contraseña actual</label>
          <PasswordInput id="pw-current" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
        </div>
        <div className="field">
          <label htmlFor="pw-new">Nueva contraseña</label>
          <PasswordInput id="pw-new" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" required minLength={10} maxLength={72} />
        </div>
        <div className="field">
          <label htmlFor="pw-confirm">Repite la nueva contraseña</label>
          <PasswordInput id="pw-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
          {mismatch && <small style={{ color: 'var(--danger)' }}>No coinciden</small>}
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn--primary" disabled={saving || !current || !next || mismatch}>
            {saving ? 'Actualizando...' : 'Cambiar contraseña'}
          </button>
        </div>
      </form>

      <div className="profile-sessions">
        <div>
          <b>Sesiones abiertas: {sessions}</b>
          <div className="cell-sub">Si usaste tu cuenta en otro equipo, puedes cerrar esas sesiones.</div>
        </div>
        <button type="button" className="btn btn--outline" onClick={closeOthers} disabled={closing || sessions <= 1}>
          {closing ? 'Cerrando...' : 'Cerrar las demás'}
        </button>
      </div>
    </section>
  );
}
