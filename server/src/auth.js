import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { q } from './db.js';

const issue = (u) => ({
  token: jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: '7d' }),
  user: { id: u.id, email: u.email, name: u.name, role: u.role },
});

export async function signup(req, res) {
  const { email, password, name } = req.body ?? {};
  if (![email, password, name].every((v) => typeof v === 'string' && v.trim()) || password.length < 6)
    return res.status(400).json({ error: 'email, name and password (6+ chars) required' });
  // role is never read from the request
  const [u] = await q(
    `INSERT INTO users(email,name,password_hash) VALUES($1,$2,$3)
     ON CONFLICT (email) DO NOTHING RETURNING *`,
    [email.trim().toLowerCase(), name.trim(), await bcrypt.hash(password, 10)]);
  if (!u) return res.status(409).json({ error: 'email already registered' });
  res.status(201).json(issue(u));
}

export async function login(req, res) {
  const { email, password } = req.body ?? {};
  const [u] = await q('SELECT * FROM users WHERE email=$1', [String(email ?? '').trim().toLowerCase()]);
  if (!u || !(await bcrypt.compare(String(password ?? ''), u.password_hash)))
    return res.status(401).json({ error: 'invalid email or password' });
  res.json(issue(u));
}

export const requireRole = (...roles) => (req, res, next) => {
  try {
    req.user = jwt.verify((req.headers.authorization ?? '').replace(/^Bearer /, ''), process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'login required' });
  }
  if (roles.length && !roles.includes(req.user.role)) return res.status(403).json({ error: 'forbidden' });
  next();
};

export const optionalAuth = (req, res, next) => {
  try { req.user = jwt.verify((req.headers.authorization ?? '').replace(/^Bearer /, ''), process.env.JWT_SECRET); }
  catch { req.user = null; }
  next();
};

export async function seedAdmin() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;
  await q(
    `INSERT INTO users(email,name,password_hash,role) VALUES($1,'Admin',$2,'admin')
     ON CONFLICT (email) DO NOTHING`,
    [ADMIN_EMAIL.toLowerCase(), await bcrypt.hash(ADMIN_PASSWORD, 10)]);
}
