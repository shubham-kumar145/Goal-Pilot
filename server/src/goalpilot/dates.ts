// Turns words like "yesterday", "last 30 days", "till Sunday", "kal", "is hafte" into dates.
import { addDays, ymd } from '../lib/format';

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export function parseDateRange(text: string, now = new Date()): { from?: string; to?: string; days?: number } {
  const t = text.toLowerCase();
  const n = t.match(/(?:last|past|previous|pichle|pichhle)\s+(\d{1,3})\s*(?:days|day|din)/);
  if (n) {
    const d = Number(n[1]);
    return { from: ymd(addDays(now, -(d - 1))), to: ymd(now), days: d };
  }
  if (/\b(day before yesterday|parso)\b/.test(t)) { const d = ymd(addDays(now, -2)); return { from: d, to: d, days: 1 }; }
  if (/\b(yesterday|kal\b(?! tak))/.test(t) && !/\b(till|until|tak|by)\s+(tomorrow|kal)/.test(t)) { const d = ymd(addDays(now, -1)); return { from: d, to: d, days: 1 }; }
  if (/\b(today|aaj|today's)\b/.test(t)) { const d = ymd(now); return { from: d, to: d, days: 1 }; }
  if (/\b(this week|is hafte|is week)\b/.test(t)) {
    const mon = addDays(now, -((now.getDay() + 6) % 7));
    return { from: ymd(mon), to: ymd(now), days: (now.getDay() + 6) % 7 + 1 };
  }
  if (/\blast week\b/.test(t)) {
    const mon = addDays(now, -((now.getDay() + 6) % 7) - 7);
    return { from: ymd(mon), to: ymd(addDays(mon, 6)), days: 7 };
  }
  if (/\b(this month|is mahine|is month)\b/.test(t)) {
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: ymd(first), to: ymd(now), days: now.getDate() };
  }
  if (/\blast month\b/.test(t)) {
    const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const last = new Date(now.getFullYear(), now.getMonth(), 0);
    return { from: ymd(first), to: ymd(last), days: last.getDate() };
  }
  return {};
}

/** "till Sunday", "until 30 Nov", "for 3 days", "kal tak" -> end date (ISO, end of day). */
export function parseUntil(text: string, now = new Date()): string | undefined {
  const t = text.toLowerCase();
  const end = (d: Date) => { const x = new Date(d); x.setHours(23, 59, 59, 0); return x.toISOString(); };
  const wd = t.match(/(?:till|until|upto|up to|through|by)\s+(?:this\s+|next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)/) ?? t.match(/(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\s+tak/);
  if (wd) {
    const target = WEEKDAYS.indexOf(wd[1]);
    let diff = (target - now.getDay() + 7) % 7;
    if (diff === 0) diff = 7;
    return end(addDays(now, diff));
  }
  if (/(till|until|by)\s+tomorrow|kal tak/.test(t)) return end(addDays(now, 1));
  if (/(till|until)\s+(tonight|today)|aaj tak/.test(t)) return end(now);
  const forDays = t.match(/for\s+(\d{1,2})\s+days|(\d{1,2})\s+din\s+(?:ke liye|tak)/);
  if (forDays) return end(addDays(now, Number(forDays[1] ?? forDays[2]) - 1));
  const date = t.match(/(?:till|until|upto|by)\s+(\d{1,2})\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/);
  if (date) {
    const m = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(date[2]);
    let d = new Date(now.getFullYear(), m, Number(date[1]));
    if (d < now) d = new Date(now.getFullYear() + 1, m, Number(date[1]));
    return end(d);
  }
  if (/end of (the )?week/.test(t)) return end(addDays(now, (7 - now.getDay()) % 7));
  return undefined;
}
