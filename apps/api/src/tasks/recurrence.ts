export interface RuleLike { frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM'; interval: number; daysOfWeek: number[]; dayOfMonth: number | null; startsOn: Date; endsOn: Date | null }
const MS = 864e5;
const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / MS);

/** Pure: does this rule produce an occurrence on `d` (UTC date)? */
export function occursOn(r: RuleLike, d: Date): boolean {
  if (d < r.startsOn || (r.endsOn && d > r.endsOn)) return false;
  const n = Math.max(1, r.interval);
  switch (r.frequency) {
    case 'DAILY': case 'CUSTOM': return daysBetween(r.startsOn, d) % n === 0;
    case 'WEEKLY': {
      const dows = r.daysOfWeek.length ? r.daysOfWeek : [r.startsOn.getUTCDay()];
      const startMonday = new Date(r.startsOn.getTime() - ((r.startsOn.getUTCDay() + 6) % 7) * MS);
      const weeks = Math.floor(daysBetween(startMonday, d) / 7);
      return dows.includes(d.getUTCDay()) && weeks % n === 0;
    }
    case 'MONTHLY': {
      const months = (d.getUTCFullYear() - r.startsOn.getUTCFullYear()) * 12 + d.getUTCMonth() - r.startsOn.getUTCMonth();
      const want = r.dayOfMonth ?? r.startsOn.getUTCDate();
      const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
      return months % n === 0 && d.getUTCDate() === Math.min(want, lastDay);
    }
  }
}
export function occurrencesBetween(r: RuleLike, from: Date, to: Date): Date[] {
  const out: Date[] = [];
  for (let t = from.getTime(); t <= to.getTime(); t += MS) { const d = new Date(t); if (occursOn(r, d)) out.push(d); }
  return out;
}
