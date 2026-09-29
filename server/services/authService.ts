import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { db } from '../db/database.js';
import { UserSession } from '../../src/types/index.js';

const JWT_SECRET = process.env.JWT_SECRET || 'wol-rpi-secret-key-change-in-production';

// Rate limiting in-memory store
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 }); // 15 min window
    return true;
  }
  if (entry.count >= 10) {
    return false; // Rate limit exceeded (10 attempts / 15 min)
  }
  entry.count++;
  return true;
}

export function resetRateLimit(ip: string): void {
  loginAttempts.delete(ip);
}

export function isSetupComplete(): boolean {
  const row = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  return (row?.count ?? 0) > 0;
}

export function setupInitialAdmin(username: string, password: string): UserSession {
  if (isSetupComplete()) {
    throw new Error('Initial setup is already completed');
  }

  if (!username || username.trim().length < 3) {
    throw new Error('Username must be at least 3 characters');
  }

  if (!password || password.length < 6) {
    throw new Error('Password must be at least 6 characters');
  }

  const salt = bcrypt.genSaltSync(10);
  const hash = bcrypt.hashSync(password, salt);
  const now = new Date().toISOString();

  const stmt = db.prepare('INSERT INTO users (username, password_hash, created_at, last_login) VALUES (?, ?, ?, ?)');
  const res = stmt.run(username.trim(), hash, now, now);
  const id = Number(res.lastInsertRowid);

  return {
    id,
    username: username.trim(),
    created_at: now,
    last_login: now,
  };
}

export function login(username: string, password: string): { user: UserSession; token: string } {
  const row = db.prepare('SELECT id, username, password_hash, created_at, last_login FROM users WHERE username = ?').get(username.trim()) as any;

  if (!row) {
    throw new Error('Invalid username or password');
  }

  const valid = bcrypt.compareSync(password, row.password_hash);
  if (!valid) {
    throw new Error('Invalid username or password');
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE users SET last_login = ? WHERE id = ?').run(now, row.id);

  const user: UserSession = {
    id: row.id,
    username: row.username,
    created_at: row.created_at,
    last_login: now,
  };

  const token = jwt.sign(
    { id: user.id, username: user.username },
    JWT_SECRET,
    { expiresIn: '30d' }
  );

  return { user, token };
}

export function verifyToken(token: string): { id: number; username: string } | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { id: number; username: string };
    return decoded;
  } catch {
    return null;
  }
}

export function getUserById(id: number): UserSession | null {
  const row = db.prepare('SELECT id, username, created_at, last_login FROM users WHERE id = ?').get(id) as any;
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    created_at: row.created_at,
    last_login: row.last_login,
  };
}

export function changePassword(userId: number, currentPass: string, newPass: string): void {
  const row = db.prepare('SELECT id, password_hash FROM users WHERE id = ?').get(userId) as any;
  if (!row) {
    throw new Error('User not found');
  }

  const valid = bcrypt.compareSync(currentPass, row.password_hash);
  if (!valid) {
    throw new Error('Current password is incorrect');
  }

  if (!newPass || newPass.length < 6) {
    throw new Error('New password must be at least 6 characters');
  }

  const salt = bcrypt.genSaltSync(10);
  const hash = bcrypt.hashSync(newPass, salt);

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, userId);
}
