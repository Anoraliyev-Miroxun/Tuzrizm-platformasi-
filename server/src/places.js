// Joylar ombori: SQLite'dan xotiraga yuklanadi, qidiruv va filtrlash shu yerda.
import { db } from './db.js';
import { openStatus } from '../../client/src/lib/hours.js';

export const CATEGORIES = ['heritage', 'museum', 'attraction', 'park', 'entertainment', 'theater', 'cinema', 'mall', 'restaurant', 'hotel'];
export const CITIES = {
  toshkent: { uz: 'Toshkent', ru: 'Ташкент', en: 'Tashkent', lat: 41.3111, lng: 69.2797 },
  samarqand: { uz: 'Samarqand', ru: 'Самарканд', en: 'Samarkand', lat: 39.6542, lng: 66.9597 },
  buxoro: { uz: 'Buxoro', ru: 'Бухара', en: 'Bukhara', lat: 39.7747, lng: 64.4286 },
  xiva: { uz: 'Xiva', ru: 'Хива', en: 'Khiva', lat: 41.3783, lng: 60.3639 },
  shahrisabz: { uz: 'Shahrisabz', ru: 'Шахрисабз', en: 'Shahrisabz', lat: 39.0578, lng: 66.8342 },
  nukus: { uz: 'Nukus', ru: 'Нукус', en: 'Nukus', lat: 42.4600, lng: 59.6100 },
  fargona: { uz: "Farg'ona", ru: 'Фергана', en: 'Fergana', lat: 40.3864, lng: 71.7864 },
  qoqon: { uz: "Qo'qon", ru: 'Коканд', en: 'Kokand', lat: 40.5286, lng: 70.9425 },
  chimyon: { uz: 'Chimyon / Chorvoq', ru: 'Чимган / Чарвак', en: 'Chimgan / Charvak', lat: 41.55, lng: 70.0 },
};
// Qidiruvda kategoriya so'zlarini tanish uchun
const CATEGORY_WORDS = {
  heritage: 'obida obidalar madaniy meros tarixiy yodgorlik madrasa masjid maqbara heritage monument mosque madrasah памятник мечеть',
  museum: 'muzey muzeylar museum музей',
  attraction: 'diqqatga sazovor joy attraction bozor bazaar sight достопримечательность',
  park: "park bog' xiyobon garden сад парк",
  entertainment: "ko'ngilochar attraksion dam olish entertainment fun развлечения аттракцион",
  theater: 'teatr opera balet theater theatre театр',
  cinema: 'kino kinoteatr cinema movie кинотеатр кино',
  mall: 'savdo markazi mall shopping magazin moll молл тц торговый',
  restaurant: 'restoran kafe ovqat taom osh plov restaurant cafe food ресторан кафе',
  hotel: "mehmonxona hotel otel hostel tunash гостиница отель",
};

const CYR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 's', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h' };

/** Qidiruv uchun normallashtirish: kirill→lotin, apostroflar, x/h/kh, q/k, c/s */
export function norm(s = '') {
  let t = String(s).toLowerCase().replace(/[ʻʼ'’`‘]/g, '');
  t = t.replace(/[а-яёўқғҳ]/g, (ch) => CYR[ch] ?? ch);
  t = t.replace(/kh/g, 'x').replace(/h/g, 'x').replace(/q/g, 'k').replace(/c/g, 's').replace(/w/g, 'v').replace(/dj/g, 'j');
  return t.replace(/[^a-z0-9]+/g, ' ').trim();
}
const tokens = (s) => norm(s).split(' ').filter(Boolean);

function lev(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

export function haversine(a, b) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const parse = (s, d) => {
  try { return JSON.parse(s); } catch { return d; }
};

let cache = null;

function rowToPlace(r) {
  return {
    id: r.id, slug: r.slug, category: r.category, city: r.city,
    name: { uz: r.name_uz, ru: r.name_ru || r.name_uz, en: r.name_en || r.name_uz },
    aliases: r.aliases, desc: { uz: r.desc_uz, en: r.desc_en },
    lat: r.lat, lng: r.lng, address: r.address, hours: r.hours,
    price: { uz: r.price_uz, en: r.price_en, from: r.price_from },
    services: parse(r.services, []), phone: r.phone, website: r.website,
    extra: parse(r.extra, {}), photos: parse(r.photos, []),
    source: r.source, sourceUrl: r.source_url, featured: !!r.featured,
    rating: r.rating_avg ? Math.round(r.rating_avg * 10) / 10 : null, reviews: r.rating_count || 0,
    updatedAt: r.updated_at,
  };
}

export function loadPlaces() {
  const rows = db.prepare(`
    SELECT p.*, AVG(r.rating) AS rating_avg, COUNT(r.id) AS rating_count
    FROM places p LEFT JOIN reviews r ON r.place_id = p.id GROUP BY p.id`).all();
  cache = rows.map(rowToPlace).map((p) => {
    const city = CITIES[p.city] || {};
    p._name = new Set(tokens([p.name.uz, p.name.ru, p.name.en, p.aliases].join(' ')));
    p._meta = new Set(tokens([city.uz, city.ru, city.en, p.city, CATEGORY_WORDS[p.category], p.extra?.cuisine, p.extra?.tags].join(' ')));
    p._desc = new Set(tokens([p.desc.uz, p.desc.en, p.address].join(' ')));
    p._fullName = norm([p.name.uz, p.name.ru, p.name.en].join(' | '));
    return p;
  });
  return cache;
}
export const allPlaces = () => cache || loadPlaces();
export const invalidate = () => { cache = null; };

function tokenScore(q, set, weight) {
  let best = 0;
  for (const t of set) {
    let s = 0;
    if (t === q) s = 3;
    else if (t.startsWith(q) && q.length >= 2) s = 2.4;
    else if (q.length >= 4 && t.includes(q)) s = 1.8;
    else if (q.length >= 4) {
      const max = q.length >= 7 ? 2 : q.length >= 5 ? 2 : 1;
      if (lev(q, t, max) <= max) s = 1.4;
    }
    if (s > best) best = s;
    if (best === 3) break;
  }
  return best * weight;
}

export function scorePlace(p, qTokens, qNorm) {
  let total = 0;
  for (const q of qTokens) {
    const s = Math.max(tokenScore(q, p._name, 1.6), tokenScore(q, p._meta, 0.9), tokenScore(q, p._desc, 0.35));
    if (s === 0) return 0; // har bir so'z biror joyda topilishi shart
    total += s;
  }
  if (qNorm.length > 3 && p._fullName.includes(qNorm)) total += 4;
  if (p.featured) total += 0.8;
  if (p.photos.length) total += 0.3;
  return total;
}

/** Ro'yxat uchun yengil ko'rinish */
export function brief(p, lang = 'uz', origin) {
  const st = openStatus(p.hours);
  const o = {
    id: p.id, slug: p.slug, category: p.category, city: p.city, name: p.name,
    lat: p.lat, lng: p.lng, address: p.address, rating: p.rating, reviews: p.reviews,
    priceFrom: p.price.from, photo: p.photos[0]?.src || null, featured: p.featured,
    open: st.state, cuisine: p.extra?.cuisine || null, stars: p.extra?.stars || null,
    short: (p.desc[lang === 'en' ? 'en' : 'uz'] || p.desc.uz || p.desc.en || '').slice(0, 140),
  };
  if (origin) o.distance = Math.round(haversine(origin, p) * 100) / 100;
  return o;
}

export function search({ q = '', category, city, open, lat, lng, radius, sort, limit = 200, featured, lang }) {
  let list = allPlaces();
  const cats = category ? String(category).split(',').filter(Boolean) : null;
  if (cats) list = list.filter((p) => cats.includes(p.category));
  if (city) list = list.filter((p) => p.city === city);
  if (featured) list = list.filter((p) => p.featured);
  if (open) list = list.filter((p) => openStatus(p.hours).state === 'open');
  const origin = lat && lng ? { lat: Number(lat), lng: Number(lng) } : null;
  if (origin && radius) list = list.filter((p) => haversine(origin, p) <= Number(radius));

  let scored;
  const qTokens = tokens(q).filter((t) => t.length >= 2 || /\d/.test(t));
  if (qTokens.length) {
    const qn = norm(q);
    scored = list.map((p) => ({ p, s: scorePlace(p, qTokens, qn) })).filter((x) => x.s > 0);
  } else {
    scored = list.map((p) => ({ p, s: (p.featured ? 2 : 0) + (p.photos.length ? 1 : 0) + (p.rating || 0) / 5 }));
  }
  if (sort === 'distance' && origin) scored.sort((a, b) => haversine(origin, a.p) - haversine(origin, b.p));
  else if (sort === 'rating') scored.sort((a, b) => (b.p.rating || 0) - (a.p.rating || 0) || b.s - a.s);
  else if (sort === 'price') scored.sort((a, b) => (a.p.price.from ?? 1e12) - (b.p.price.from ?? 1e12));
  else scored.sort((a, b) => b.s - a.s);

  const total = scored.length;
  return { total, items: scored.slice(0, Math.min(Number(limit) || 200, 3000)).map((x) => brief(x.p, lang, origin)) };
}

export function nearby(place, { radiusKm = 2, limit = 6 } = {}) {
  const groups = { restaurant: [], hotel: [], other: [] };
  for (const p of allPlaces()) {
    if (p.id === place.id) continue;
    const d = haversine(place, p);
    if (d > radiusKm * (p.category === 'hotel' ? 1.5 : 1)) continue;
    const key = p.category === 'restaurant' ? 'restaurant' : p.category === 'hotel' ? 'hotel' : 'other';
    groups[key].push({ ...brief(p), distance: Math.round(d * 100) / 100 });
  }
  for (const k of Object.keys(groups)) groups[k] = groups[k].sort((a, b) => a.distance - b.distance).slice(0, limit);
  return groups;
}

export const findBySlug = (slug) => allPlaces().find((p) => p.slug === slug);
export const findById = (id) => allPlaces().find((p) => p.id === Number(id));

export function publicPlace(p) {
  const { _name, _meta, _desc, _fullName, ...rest } = p;
  return { ...rest, status: openStatus(p.hours) };
}

export function stats() {
  const byCat = {};
  const byCity = {};
  for (const p of allPlaces()) {
    byCat[p.category] = (byCat[p.category] || 0) + 1;
    byCity[p.city] = (byCity[p.city] || 0) + 1;
  }
  return { byCat, byCity, total: allPlaces().length };
}

const COLS = ['slug', 'category', 'city', 'name_uz', 'name_ru', 'name_en', 'aliases', 'desc_uz', 'desc_en', 'lat', 'lng', 'address', 'hours', 'price_uz', 'price_en', 'price_from', 'services', 'phone', 'website', 'extra', 'photos', 'source', 'source_url', 'featured'];

export function toRow(p) {
  return {
    slug: p.slug, category: p.category, city: p.city,
    name_uz: p.name?.uz, name_ru: p.name?.ru || null, name_en: p.name?.en || null,
    aliases: p.aliases || '', desc_uz: p.desc?.uz || '', desc_en: p.desc?.en || '',
    lat: Number(p.lat), lng: Number(p.lng), address: p.address || '', hours: p.hours || '',
    price_uz: p.price?.uz || '', price_en: p.price?.en || '',
    price_from: p.price?.from === '' || p.price?.from == null ? null : Number(p.price.from),
    services: JSON.stringify(p.services || []), phone: p.phone || '', website: p.website || '',
    extra: JSON.stringify(p.extra || {}), photos: JSON.stringify(p.photos || []),
    source: p.source || 'admin', source_url: p.sourceUrl || p.source_url || '', featured: p.featured ? 1 : 0,
  };
}

export function upsertPlace(p) {
  const row = toRow(p);
  db.prepare(`INSERT INTO places (${COLS.join(',')}) VALUES (${COLS.map((c) => '@' + c).join(',')})
    ON CONFLICT(slug) DO UPDATE SET ${COLS.filter((c) => c !== 'slug').map((c) => `${c}=excluded.${c}`).join(',')}, updated_at=datetime('now')`).run(row);
  invalidate();
  return db.prepare('SELECT id FROM places WHERE slug=?').get(row.slug).id;
}
