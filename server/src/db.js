import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = process.env.DATA_DIR || path.resolve(__dirname, '../data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const db = new Database(path.join(DATA_DIR, 'sayyoh.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  lang TEXT NOT NULL DEFAULT 'uz',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS places (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  city TEXT NOT NULL,
  name_uz TEXT NOT NULL, name_ru TEXT, name_en TEXT,
  aliases TEXT DEFAULT '',
  desc_uz TEXT DEFAULT '', desc_en TEXT DEFAULT '',
  lat REAL NOT NULL, lng REAL NOT NULL,
  address TEXT DEFAULT '',
  hours TEXT DEFAULT '',
  price_uz TEXT DEFAULT '', price_en TEXT DEFAULT '', price_from INTEGER,
  services TEXT DEFAULT '[]',
  phone TEXT DEFAULT '', website TEXT DEFAULT '',
  extra TEXT DEFAULT '{}',
  photos TEXT DEFAULT '[]',
  source TEXT DEFAULT 'admin', source_url TEXT DEFAULT '',
  featured INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_places_cat ON places(category);
CREATE INDEX IF NOT EXISTS idx_places_city ON places(city);
CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  place_id INTEGER NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, place_id)
);
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  place_id INTEGER NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  text TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, place_id)
);
CREATE TABLE IF NOT EXISTS trip_items (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  place_id INTEGER NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  day INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 0,
  note TEXT DEFAULT '',
  PRIMARY KEY (user_id, place_id)
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
`);

// Migratsiyalar (eski bazalar uchun)
const placeCols = db.prepare('PRAGMA table_info(places)').all().map((c) => c.name);
// edited=1 — joy admin tomonidan qo'shilgan yoki tahrirlangan: seed uni qayta yozmaydi
if (!placeCols.includes('edited')) db.exec('ALTER TABLE places ADD COLUMN edited INTEGER NOT NULL DEFAULT 0');
if (!placeCols.includes('hidden')) db.exec('ALTER TABLE places ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0');
// Admin o'chirgan seed joylari keyingi seed'da qaytib kelmasligi uchun
db.exec('CREATE TABLE IF NOT EXISTS deleted_slugs (slug TEXT PRIMARY KEY, deleted_at TEXT DEFAULT (datetime(\'now\')))');
db.exec("UPDATE places SET edited=1 WHERE source='admin' AND edited=0");

export function getSetting(key) {
  return db.prepare('SELECT value FROM settings WHERE key = ?').get(key)?.value;
}
export function setSetting(key, value) {
  db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, value);
}
