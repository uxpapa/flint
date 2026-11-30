/** Yerevan is UTC+4 all year. Everything in the app is expressed in that zone. */
const OFFSET_HOURS = 4;
const HOUR_MS = 3_600_000;

const pad = (n: number) => String(n).padStart(2, '0');

function parts(date: string): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number);
  return [y, m, d];
}

/** Business date (YYYY-MM-DD) in Yerevan for an instant. */
export function dateOf(ms: number): string {
  const d = new Date(ms + OFFSET_HOURS * HOUR_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function today(nowMs: number = Date.now()): string {
  return dateOf(nowMs);
}

/** Current Yerevan wall-clock hour (0–23). */
export function currentHour(nowMs: number = Date.now()): number {
  return new Date(nowMs + OFFSET_HOURS * HOUR_MS).getUTCHours();
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = parts(date);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** 0 = Monday … 6 = Sunday */
export function weekday(date: string): number {
  const [y, m, d] = parts(date);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

/** Instant at which `hour` of business day `date` starts. `hour` may exceed 24. */
export function slotStartMs(date: string, hour: number): number {
  const [y, m, d] = parts(date);
  return Date.UTC(y, m - 1, d, hour - OFFSET_HOURS);
}

/** ISO timestamp with the fixed Yerevan offset, for the database. */
export function slotStartIso(date: string, hour: number): string {
  return new Date(slotStartMs(date, hour)).toISOString();
}

export function formatHour(hour: number): string {
  return `${pad(((hour % 24) + 24) % 24)}:00`;
}

export function formatRange(startHour: number, hours: number): string {
  return `${formatHour(startHour)}–${formatHour(startHour + hours)}`;
}

export function dayOfMonth(date: string): number {
  return parts(date)[2];
}

export function monthIndex(date: string): number {
  return parts(date)[1] - 1;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((slotStartMs(to, 0) - slotStartMs(from, 0)) / (24 * HOUR_MS));
}

export function nextDays(from: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(from, i));
}
