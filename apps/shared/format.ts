// Indian formats: ₹1,49,999 and dates like 12 Nov 2026.
export const inr = (n?: number | null) => (n === undefined || n === null ? '—' : '₹' + Math.round(n).toLocaleString('en-IN'));
export const num = (n?: number | null) => (n === undefined || n === null ? '—' : n.toLocaleString('en-IN'));
export const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;
export const date = (d?: string | Date) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const dateTime = (d?: string | Date) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function timeAgo(d?: string | Date) {
  if (!d) return '';
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return date(d);
}
export const offPct = (price: number, mrp: number) => (mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0);
export const title = (s?: string) => (s ? s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : '');
