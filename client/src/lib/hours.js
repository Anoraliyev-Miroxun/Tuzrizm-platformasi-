// Ish vaqti: "1-7 09:00-18:00", "2-7 10:00-17:00", "24/7" va OSM formatidagi
// "Mo-Fr 09:00-18:00; Sa 10:00-16:00; Su off" kabi satrlarni tushunadi.
// Server ham, brauzer ham shu modulni ishlatadi. Vaqt mintaqasi: Toshkent (UTC+5).

const DAY_CODES = { mo: 0, tu: 1, we: 2, th: 3, fr: 4, sa: 5, su: 6 };
const TZ_OFFSET_MIN = 5 * 60;

function parseDays(token) {
  const days = new Set();
  for (const part of token.split(',')) {
    const p = part.trim().toLowerCase();
    if (!p) continue;
    const m = p.match(/^([a-z]{2}|[1-7])(?:\s*-\s*([a-z]{2}|[1-7]))?$/);
    if (!m) return null;
    const idx = (x) => (/\d/.test(x) ? Number(x) - 1 : DAY_CODES[x]);
    const a = idx(m[1]);
    const b = m[2] !== undefined ? idx(m[2]) : a;
    if (a === undefined || b === undefined) return null;
    for (let i = a; ; i = (i + 1) % 7) {
      days.add(i);
      if (i === b) break;
    }
  }
  return days;
}

function toMin(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
}

/** @returns {Array<Array<[number,number]>>|null} 7 kun (Du..Ya), har biri [boshlanish, tugash] daqiqalarda */
export function parseHours(spec) {
  if (!spec || typeof spec !== 'string') return null;
  const s = spec.trim();
  const week = Array.from({ length: 7 }, () => []);
  if (s === '24/7') return week.map(() => [[0, 1440]]);
  for (const rule of s.split(';')) {
    const r = rule.trim();
    if (!r) continue;
    const m = r.match(/^([A-Za-z1-7,\-\s]+?)\s+(off|closed|[\d:,\-\s+]+)$/i);
    let days, times;
    if (m) {
      days = parseDays(m[1]);
      times = m[2];
    } else if (/^[\d:,\-\s]+$/.test(r)) {
      days = new Set([0, 1, 2, 3, 4, 5, 6]);
      times = r;
    } else return null;
    if (!days) return null;
    if (/off|closed/i.test(times)) {
      days.forEach((d) => (week[d] = []));
      continue;
    }
    const ranges = [];
    for (const tr of times.split(',')) {
      const mm = tr.trim().match(/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})\+?$/);
      if (!mm) return null;
      let a = toMin(mm[1]);
      let b = toMin(mm[2]);
      if (b <= a) b += 1440; // yarim tundan o'tadi
      ranges.push([a, b]);
    }
    days.forEach((d) => (week[d] = ranges));
  }
  return week;
}

export function tashkentNow(date = new Date()) {
  const t = new Date(date.getTime() + (TZ_OFFSET_MIN + date.getTimezoneOffset()) * 60000);
  return { day: (t.getDay() + 6) % 7, min: t.getHours() * 60 + t.getMinutes() };
}

/** @returns {{state:'open'|'closed'|'unknown', closesAt?:number, opensAt?:{day:number,min:number}, always?:boolean}} */
export function openStatus(spec, date = new Date()) {
  const week = parseHours(spec);
  if (!week) return { state: 'unknown' };
  if (week.every((d) => d.length === 1 && d[0][0] === 0 && d[0][1] >= 1440)) return { state: 'open', always: true };
  const { day, min } = tashkentNow(date);
  const prev = (day + 6) % 7;
  for (const [a, b] of week[day]) if (min >= a && min < b) return { state: 'open', closesAt: b % 1440 };
  for (const [a, b] of week[prev]) if (b > 1440 && min < b - 1440) return { state: 'open', closesAt: b - 1440 };
  for (let i = 0; i < 8; i++) {
    const d = (day + i) % 7;
    const next = week[d].map((r) => r[0]).filter((a) => i > 0 || a > min).sort((x, y) => x - y)[0];
    if (next !== undefined) return { state: 'closed', opensAt: { day: d, min: next, inDays: i } };
  }
  return { state: 'closed' };
}

export const fmtMin = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
