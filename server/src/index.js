import compression from 'compression';
import cookieParser from 'cookie-parser';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { attachUser, login, logout, publicUser, register, requireAdmin, requireUser } from './auth.js';
import { db, UPLOAD_DIR } from './db.js';
import {
  allPlaces, CATEGORIES, CITIES, findById, findBySlug, invalidate, brief,
  nearby, publicPlace, search, stats, upsertPlace,
} from './places.js';
import { runSeed } from './seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

if (db.prepare('SELECT COUNT(*) c FROM places').get().c === 0) runSeed();

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      scriptSrc: ["'self'"],
      connectSrc: ["'self'"],
      upgradeInsecureRequests: null,
    },
  },
  crossOriginEmbedderPolicy: false,
  strictTransportSecurity: false,
}));
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(attachUser);

const api = express.Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

// ---------- Auth ----------
api.post('/auth/register', authLimiter, register);
api.post('/auth/login', authLimiter, login);
api.post('/auth/logout', logout);
api.get('/auth/me', (req, res) => res.json({ user: publicUser(req.user) }));
api.patch('/auth/me', requireUser, (req, res) => {
  const lang = ['uz', 'ru', 'en'].includes(req.body?.lang) ? req.body.lang : req.user.lang;
  const name = String(req.body?.name || req.user.name).trim().slice(0, 60) || req.user.name;
  db.prepare('UPDATE users SET lang=?, name=? WHERE id=?').run(lang, name, req.user.id);
  res.json({ user: publicUser({ ...req.user, lang, name }) });
});

// ---------- Ma'lumotnoma ----------
api.get('/meta', (_req, res) => res.json({ categories: CATEGORIES, cities: CITIES, ...stats() }));

// ---------- Joylar ----------
api.get('/places', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(search({ ...req.query, open: req.query.open === '1', featured: req.query.featured === '1' }));
});

api.get('/suggest', (req, res) => {
  const { items } = search({ q: req.query.q || '', limit: 8, lang: req.query.lang });
  res.json({ items });
});

api.get('/places/:slug', (req, res) => {
  const p = findBySlug(req.params.slug);
  if (!p) return res.status(404).json({ error: 'not_found', message: 'Joy topilmadi' });
  const reviews = db.prepare(`SELECT r.id, r.rating, r.text, r.created_at, u.name, r.user_id
    FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.place_id = ? ORDER BY r.created_at DESC LIMIT 50`).all(p.id);
  const me = req.user ? {
    favorite: !!db.prepare('SELECT 1 FROM favorites WHERE user_id=? AND place_id=?').get(req.user.id, p.id),
    inTrip: !!db.prepare('SELECT 1 FROM trip_items WHERE user_id=? AND place_id=?').get(req.user.id, p.id),
  } : null;
  res.json({ place: publicPlace(p), nearby: nearby(p), reviews, me });
});

api.post('/places/:slug/reviews', requireUser, (req, res) => {
  const p = findBySlug(req.params.slug);
  if (!p) return res.status(404).json({ error: 'not_found' });
  const rating = Math.round(Number(req.body?.rating));
  if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ error: 'rating', message: 'Baho 1–5 oralig\'ida' });
  const text = String(req.body?.text || '').trim().slice(0, 1000);
  db.prepare(`INSERT INTO reviews (user_id, place_id, rating, text) VALUES (?,?,?,?)
    ON CONFLICT(user_id, place_id) DO UPDATE SET rating=excluded.rating, text=excluded.text, created_at=datetime('now')`)
    .run(req.user.id, p.id, rating, text);
  invalidate();
  res.status(201).json({ ok: true });
});

api.delete('/reviews/:id', requireUser, (req, res) => {
  const r = db.prepare('SELECT * FROM reviews WHERE id=?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'not_found' });
  if (r.user_id !== req.user.id && req.user.role !== 'admin') return res.status(403).json({ error: 'forbidden' });
  db.prepare('DELETE FROM reviews WHERE id=?').run(r.id);
  invalidate();
  res.json({ ok: true });
});

// ---------- Sevimlilar ----------
api.get('/favorites', requireUser, (req, res) => {
  const ids = db.prepare('SELECT place_id FROM favorites WHERE user_id=? ORDER BY created_at DESC').all(req.user.id);
  res.json({ items: ids.map((r) => findById(r.place_id)).filter(Boolean).map((p) => brief(p, req.user.lang)) });
});
api.put('/favorites/:id', requireUser, (req, res) => {
  if (!findById(req.params.id)) return res.status(404).json({ error: 'not_found' });
  db.prepare('INSERT OR IGNORE INTO favorites (user_id, place_id) VALUES (?,?)').run(req.user.id, req.params.id);
  res.json({ ok: true });
});
api.delete('/favorites/:id', requireUser, (req, res) => {
  db.prepare('DELETE FROM favorites WHERE user_id=? AND place_id=?').run(req.user.id, req.params.id);
  res.json({ ok: true });
});

// ---------- Sayohat rejasi ----------
function tripOf(userId, lang) {
  const rows = db.prepare('SELECT * FROM trip_items WHERE user_id=? ORDER BY day, position').all(userId);
  return rows.map((r) => {
    const p = findById(r.place_id);
    return p && { ...brief(p, lang), day: r.day, position: r.position, note: r.note, hours: p.hours };
  }).filter(Boolean);
}
api.get('/trip', requireUser, (req, res) => res.json({ items: tripOf(req.user.id, req.user.lang) }));
api.put('/trip/:id', requireUser, (req, res) => {
  if (!findById(req.params.id)) return res.status(404).json({ error: 'not_found' });
  const day = Math.min(Math.max(Number(req.body?.day) || 1, 1), 30);
  const pos = db.prepare('SELECT COALESCE(MAX(position),-1)+1 p FROM trip_items WHERE user_id=? AND day=?').get(req.user.id, day).p;
  db.prepare(`INSERT INTO trip_items (user_id, place_id, day, position, note) VALUES (?,?,?,?,?)
    ON CONFLICT(user_id, place_id) DO UPDATE SET day=excluded.day, note=COALESCE(excluded.note, note)`)
    .run(req.user.id, req.params.id, day, pos, String(req.body?.note || '').slice(0, 300));
  res.json({ items: tripOf(req.user.id, req.user.lang) });
});
api.post('/trip/reorder', requireUser, (req, res) => {
  const order = Array.isArray(req.body?.items) ? req.body.items : [];
  const st = db.prepare('UPDATE trip_items SET day=?, position=? WHERE user_id=? AND place_id=?');
  db.transaction(() => order.forEach((it, i) => st.run(Math.min(Math.max(Number(it.day) || 1, 1), 30), i, req.user.id, it.id)))();
  res.json({ items: tripOf(req.user.id, req.user.lang) });
});
api.delete('/trip/:id', requireUser, (req, res) => {
  db.prepare('DELETE FROM trip_items WHERE user_id=? AND place_id=?').run(req.user.id, req.params.id);
  res.json({ items: tripOf(req.user.id, req.user.lang) });
});

// ---------- Admin ----------
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024, files: 10 },
  fileFilter: (_req, f, cb) => cb(null, /^image\/(jpeg|png|webp|avif|heic|heif)$/.test(f.mimetype)),
});

api.get('/admin/stats', requireAdmin, (_req, res) => {
  res.json({
    ...stats(),
    users: db.prepare('SELECT COUNT(*) c FROM users').get().c,
    reviews: db.prepare('SELECT COUNT(*) c FROM reviews').get().c,
    latestUsers: db.prepare('SELECT id,name,email,role,created_at FROM users ORDER BY id DESC LIMIT 10').all(),
  });
});
api.get('/admin/places/:id', requireAdmin, (req, res) => {
  const p = findById(req.params.id);
  p ? res.json({ place: publicPlace(p) }) : res.status(404).json({ error: 'not_found' });
});

function validPlace(b) {
  const errs = [];
  if (!b?.name?.uz?.trim()) errs.push('name.uz');
  if (!CATEGORIES.includes(b?.category)) errs.push('category');
  if (!CITIES[b?.city]) errs.push('city');
  if (!(Math.abs(Number(b?.lat)) <= 90) || !(Math.abs(Number(b?.lng)) <= 180) || b?.lat === '' || b?.lng === '') errs.push('coords');
  return errs;
}
const slugify = (s) => String(s).toLowerCase().replace(/[ʻʼ'’`]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'joy';

api.post('/admin/places', requireAdmin, (req, res) => {
  const errs = validPlace(req.body);
  if (errs.length) return res.status(400).json({ error: 'validation', fields: errs, message: 'Majburiy maydonlarni to\'ldiring' });
  let slug = slugify(req.body.slug || req.body.name.en || req.body.name.uz);
  while (findBySlug(slug)) slug += '-' + crypto.randomInt(10, 99);
  const id = upsertPlace({ ...req.body, slug, source: 'admin' });
  res.status(201).json({ id, slug });
});
api.put('/admin/places/:id', requireAdmin, (req, res) => {
  const cur = findById(req.params.id);
  if (!cur) return res.status(404).json({ error: 'not_found' });
  const errs = validPlace(req.body);
  if (errs.length) return res.status(400).json({ error: 'validation', fields: errs, message: 'Majburiy maydonlarni to\'ldiring' });
  upsertPlace({ ...cur, ...req.body, slug: cur.slug, source: cur.source, sourceUrl: cur.sourceUrl });
  res.json({ id: cur.id, slug: cur.slug });
});
api.delete('/admin/places/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM places WHERE id=?').run(req.params.id);
  invalidate();
  res.json({ ok: true });
});
api.post('/admin/upload', requireAdmin, upload.array('photos', 10), async (req, res) => {
  const dir = path.join(UPLOAD_DIR, 'places');
  fs.mkdirSync(dir, { recursive: true });
  const out = [];
  for (const f of req.files || []) {
    const name = crypto.randomUUID() + '.jpg';
    await sharp(f.buffer).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(dir, name));
    out.push({ src: `/uploads/places/${name}`, author: req.user.name, license: '' });
  }
  res.json({ photos: out });
});

api.use((_req, res) => res.status(404).json({ error: 'not_found' }));
app.use('/api', api);

// ---------- Statik fayllar ----------
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true, fallthrough: false }));
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST, { maxAge: '1h', index: false, setHeaders: (res, p) => {
    if (p.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  } }));
  app.get('/{*splat}', (_req, res) => res.sendFile(path.join(CLIENT_DIST, 'index.html')));
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: 'server', message: 'Serverda xatolik yuz berdi' });
});

app.listen(PORT, () => console.log(`Sayyoh API: http://localhost:${PORT}  (joylar: ${allPlaces().length})`));
