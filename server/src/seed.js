// Boshlang'ich ma'lumotlarni bazaga yuklash.
// Server ishga tushganda seed fayli o'zgargan bo'lsa (yoki baza bo'sh bo'lsa) avtomatik chaqiriladi.
// Admin qo'shgan/tahrirlagan (edited=1) va o'chirgan joylarga tegilmaydi.
// Qo'lda: `npm run seed`.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, getSetting, setSetting, UPLOAD_DIR } from './db.js';
import { invalidate, upsertPlace } from './places.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_DIR = path.resolve(__dirname, '../seed');
const SEED_FILE = path.join(SEED_DIR, 'places.json');

export function runSeed({ log = true } = {}) {
  if (!fs.existsSync(SEED_FILE)) {
    if (log) console.warn('Seed fayli topilmadi:', SEED_FILE);
    return 0;
  }
  // Rasmlarni yuklamalar papkasiga nusxalash
  const imgSrc = path.join(SEED_DIR, 'images');
  const imgDst = path.join(UPLOAD_DIR, 'seed');
  if (fs.existsSync(imgSrc) && path.resolve(imgSrc) !== path.resolve(imgDst)) {
    fs.mkdirSync(imgDst, { recursive: true });
    for (const f of fs.readdirSync(imgSrc)) {
      const dst = path.join(imgDst, f);
      if (!fs.existsSync(dst)) fs.copyFileSync(path.join(imgSrc, f), dst);
    }
  }
  const raw = fs.readFileSync(SEED_FILE);
  const places = JSON.parse(raw);
  const slugs = new Set(places.map((p) => p.slug));
  const tx = db.transaction((list) => {
    list.forEach((p) => upsertPlace(p, { seed: true }));
    // Seed'dan olib tashlangan, admin tegmagan eski yozuvlarni tozalash
    const stale = db.prepare(`SELECT id, slug FROM places p WHERE edited=0 AND source != 'admin'
      AND NOT EXISTS (SELECT 1 FROM reviews WHERE place_id=p.id) AND NOT EXISTS (SELECT 1 FROM favorites WHERE place_id=p.id)
      AND NOT EXISTS (SELECT 1 FROM trip_items WHERE place_id=p.id)`).all().filter((r) => !slugs.has(r.slug));
    const del = db.prepare('DELETE FROM places WHERE id=?');
    stale.forEach((r) => del.run(r.id));
    return stale.length;
  });
  const removed = tx(places);
  setSetting('seed_hash', crypto.createHash('sha1').update(raw).digest('hex'));
  invalidate();
  if (log) console.log(`Seed: ${places.length} ta joy yuklandi${removed ? `, ${removed} ta eskisi olib tashlandi` : ''}`);
  return places.length;
}

export function seedIfChanged() {
  if (!fs.existsSync(SEED_FILE)) return;
  const hash = crypto.createHash('sha1').update(fs.readFileSync(SEED_FILE)).digest('hex');
  const empty = db.prepare('SELECT COUNT(*) c FROM places').get().c === 0;
  if (empty || getSetting('seed_hash') !== hash) runSeed();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) runSeed();
