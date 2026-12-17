import type { LucideIcon } from 'lucide-react';

interface Props {
  icon: LucideIcon;
  title: string;
  text?: string;
}

export function EmptyState({ icon: Icon, title, text }: Props) {
  return (
    <div className="empty-state">
      <span className="empty-state__icon"><Icon size={24} /></span>
      <strong>{title}</strong>
      {text && <p>{text}</p>}
    </div>
  );
}