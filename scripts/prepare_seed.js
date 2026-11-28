// data/seed.json -> server/seed/places.json + siqilgan rasmlar (server/seed/images)
// Ishlatish: node scripts/prepare_seed.js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW_IMG = path.join(ROOT, 'server/data/uploads/seed');
const OUT = path.join(ROOT, 'server/seed');
const OUT_IMG = path.join(OUT, 'images');
fs.mkdirSync(OUT_IMG, { recursive: true });

const places = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/seed.json'), 'utf8'));
let n = 0;
let bytes = 0;
for (const p of places) {
  const kept = [];
  for (const ph of p.photos || []) {
    if (/^https:\/\//.test(ph.src)) { kept.push(ph); continue; } // Commons rasmlari to'g'ridan-to'g'ri
    const name = path.basename(ph.src);
    const src = path.join(RAW_IMG, name);
    const dst = path.join(OUT_IMG, name);
    if (!fs.existsSync(dst)) {
      if (!fs.existsSync(src)) continue;
      try {
        await sharp(src).rotate().resize({ width: 1400, height: 1000, fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 76, mozjpeg: true, progressive: true }).toFile(dst);
      } catch (e) {
        console.warn('  ! rasm o\'tkazildi:', name, e.message);
        continue;
      }
    }
    bytes += fs.statSync(dst).size;
    n++;
    kept.push(ph);
  }
  p.photos = kept;
}
fs.writeFileSync(path.join(OUT, 'places.json'), JSON.stringify(places));
console.log(`${places.length} joy, ${n} rasm (${(bytes / 1048576).toFixed(1)} MB) -> server/seed/`);
