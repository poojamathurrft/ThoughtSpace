export const inr = (paise: number) => '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Rupee text → integer paise. Returns null if not a valid amount. */
export function toPaise(s: string): number | null {
  const t = s.trim().replace(/,/g, ''); if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [r, p = ''] = t.split('.'); return Number(r) * 100 + Number(p.padEnd(2, '0'));
}
export const fmtDate = (s?: string | null) => (s ? new Date(s.slice(0, 10) + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const hours = (m: number) => `${Math.floor(m / 60)}h ${m % 60}m`;
export const label = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
export const isoToday = () => new Date().toISOString().slice(0, 10);
