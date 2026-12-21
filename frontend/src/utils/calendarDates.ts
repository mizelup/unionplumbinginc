// Fechas locales "YYYY-MM-DD" (sin zona horaria, para que el día nunca se corra)

// La semana empieza en lunes. Para que empiece en domingo, cambia este valor a 0.
export const WEEK_START = 1;

export const pad = (n: number) => String(n).padStart(2, '0');

export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const fromISO = (iso: string) => new Date(`${iso}T00:00:00`);

export function addDays(d: Date, n: number) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

// Mantiene el día del mes cuando se puede (31 de enero + 1 mes = 28 de febrero)
export function addMonths(d: Date, n: number) {
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d.getDate(), lastDay));
  return target;
}

export const startOfWeek = (d: Date) => addDays(d, -((d.getDay() - WEEK_START + 7) % 7));

export const monthGridStart = (d: Date) => startOfWeek(new Date(d.getFullYear(), d.getMonth(), 1));

export const timeToMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export const minutesToTime = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
