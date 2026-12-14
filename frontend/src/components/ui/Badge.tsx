import type { ReactNode } from 'react';

type Tone = 'success' | 'danger' | 'info' | 'warning' | 'neutral';

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}