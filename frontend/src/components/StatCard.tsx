import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from 'lucide-react';

type Tone = 'blue' | 'green' | 'amber' | 'red' | 'violet';

interface Trend {
  label: string;
  direction: 'up' | 'down' | 'flat';
  good?: boolean; // por defecto: subir es bueno
}

interface Props {
  label: string;
  value: string | number;
  icon?: LucideIcon;
  tone?: Tone;
  trend?: Trend;
  hint?: string;
  to?: string;
}

const arrows = { up: ArrowUpRight, down: ArrowDownRight, flat: Minus };

export function StatCard({ label, value, icon: Icon, tone = 'blue', trend, hint, to }: Props) {
  const body = (
    <>
      <div className="stat-card__top">
        {Icon && (
          <span className={`stat-card__icon tone-${tone}`}>
            <Icon size={22} />
          </span>
        )}
        {trend && <TrendBadge {...trend} />}
      </div>
      <div className="stat-card__value">{value}</div>
      <div className="stat-card__label">{label}</div>
      {hint && <div className="stat-card__hint">{hint}</div>}
    </>
  );

  return to
    ? <Link to={to} className="stat-card">{body}</Link>
    : <div className="stat-card">{body}</div>;
}

function TrendBadge({ label, direction, good }: Trend) {
  const Arrow = arrows[direction] ?? Minus;
  const positive = good ?? direction === 'up';
  const cls = direction === 'flat' ? 'trend--flat' : positive ? 'trend--up' : 'trend--down';

  return (
    <span className={`trend ${cls}`}>
      <Arrow size={14} />
      {label}
    </span>
  );
}

export default StatCard;