// Boshlang'ich ma'lumotlarni bazaga yuklash.
// Agar `places` jadvali bo'sh bo'lsa, server ishga tushganda avtomatik chaqiriladi.
// Qo'lda: `npm run seed` (mavjud yozuvlar slug bo'yicha yangilanadi).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, UPLOAD_DIR } from './db.js';
import { upsertPlace, invalidate } from './places.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_DIR = path.resolve(__dirname, '../seed');

export function runSeed({ log = true } = {}) {
  const file = path.join(SEED_DIR, 'places.json');
  if (!fs.existsSync(file)) {
    if (log) console.warn('Seed fayli topilmadi:', file);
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
  const places = JSON.parse(fs.readFileSync(file, 'utf8'));
  const tx = db.transaction((list) => list.forEach((p) => upsertPlace(p)));
  tx(places);
  invalidate();
  if (log) console.log(`Seed: ${places.length} ta joy yuklandi`);
  return places.length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) runSeed();
