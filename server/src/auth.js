import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { db, getSetting, setSetting } from './db.js';

// JWT kaliti: muhit o'zgaruvchisidan yoki bazada bir marta yaratilib saqlanadi
let SECRET = process.env.JWT_SECRET || getSetting('jwt_secret');
if (!SECRET) {
  SECRET = crypto.randomBytes(48).toString('hex');
  setSetting('jwt_secret', SECRET);
}
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const COOKIE = 'sayyoh_token';
const MAX_AGE = 30 * 24 * 3600 * 1000;

export const publicUser = (u) => u && { id: u.id, name: u.name, email: u.email, role: u.role, lang: u.lang };

function issue(res, user) {
  const token = jwt.sign({ uid: user.id }, SECRET, { expiresIn: '30d' });
  res.cookie(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', maxAge: MAX_AGE,
    secure: process.env.COOKIE_SECURE === 'true',
  });
}

export function attachUser(req, _res, next) {
  const token = req.cookies?.[COOKIE];
  if (token) {
    try {
      const { uid } = jwt.verify(token, SECRET);
      req.user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid) || null;
    } catch { req.user = null; }
  }
  next();
}

export const requireUser = (req, res, next) =>
  req.user ? next() : res.status(401).json({ error: 'auth_required', message: 'Avval tizimga kiring' });
export const requireAdmin = (req, res, next) =>
  req.user?.role === 'admin' ? next() : res.status(403).json({ error: 'forbidden', message: 'Faqat administrator uchun' });

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function register(req, res) {
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (name.length < 2 || name.length > 60) return res.status(400).json({ error: 'name', message: "Ism 2–60 belgidan iborat bo'lsin" });
  if (!EMAIL_RE.test(email) || email.length > 120) return res.status(400).json({ error: 'email', message: "Email noto'g'ri" });
  if (password.length < 8 || password.length > 128) return res.status(400).json({ error: 'password', message: "Parol kamida 8 belgi bo'lsin" });
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email))
    return res.status(409).json({ error: 'exists', message: "Bu email bilan ro'yxatdan o'tilgan" });
  const isFirst = db.prepare('SELECT COUNT(*) c FROM users').get().c === 0;
  const role = ADMIN_EMAILS.includes(email) || (isFirst && process.env.NODE_ENV !== 'production') ? 'admin' : 'user';
  const lang = ['uz', 'ru', 'en', 'tr', 'de', 'fr', 'zh', 'ko', 'ja', 'ar'].includes(req.body?.lang) ? req.body.lang : 'uz';
  const info = db.prepare('INSERT INTO users (name, email, password_hash, role, lang) VALUES (?,?,?,?,?)')
    .run(name, email, bcrypt.hashSync(password, 11), role, lang);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  issue(res, user);
  res.status(201).json({ user: publicUser(user) });
}

export function login(req, res) {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(String(req.body?.password || ''), user.password_hash))
    return res.status(401).json({ error: 'invalid', message: "Email yoki parol noto'g'ri" });
  issue(res, user);
  res.json({ user: publicUser(user) });
}

export function logout(_req, res) {
  res.clearCookie(COOKIE);
  res.json({ ok: true });
}
