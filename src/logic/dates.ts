/** Local-date string helpers. All app dates are local 'YYYY-MM-DD'. */

export function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayStr(): string {
  return toLocalDateStr(new Date());
}

export function fromLocalDateStr(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function addDays(s: string, n: number): string {
  const d = fromLocalDateStr(s);
  d.setDate(d.getDate() + n);
  return toLocalDateStr(d);
}

export function dowOf(s: string): number {
  return fromLocalDateStr(s).getDay();
}

/** Monday of the week containing `s`. */
export function weekStart(s: string): string {
  const d = fromLocalDateStr(s);
  const dow = d.getDay(); // 0 Sun … 6 Sat
  const shift = dow === 0 ? -6 : 1 - dow;
  d.setDate(d.getDate() + shift);
  return toLocalDateStr(d);
}

export function daysBetween(a: string, b: string): number {
  const ms = fromLocalDateStr(b).getTime() - fromLocalDateStr(a).getTime();
  return Math.round(ms / 86400000);
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/** 'DEC 08' */
export function formatDateShort(s: string): string {
  const d = fromLocalDateStr(s);
  return `${MONTHS[d.getMonth()]} ${String(d.getDate()).padStart(2, '0')}`;
}

/** 'WED // DEC 08' */
export function formatDateWithDow(s: string): string {
  const d = fromLocalDateStr(s);
  return `${DOW[d.getDay()]} // ${formatDateShort(s)}`;
}

/** 'WED // DEC 08 2026' */
export function formatDateFull(s: string): string {
  return `${formatDateWithDow(s)} ${fromLocalDateStr(s).getFullYear()}`;
}

export function isToday(s: string): boolean {
  return s === todayStr();
}
