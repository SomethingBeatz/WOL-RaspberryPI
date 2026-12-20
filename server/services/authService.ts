import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db } from '../db/database.js';
import { UserSession } from '../../src/types/index.js';
import { getAllSettings } from './settingsService.js';

// Placeholder secrets that ship in this public repo. Anyone can read them, so
// tokens signed with them could be forged - never use them for signing.
const KNOWN_DEFAULT_SECRETS = new Set([
  'wol-rpi-secret-key-change-in-production',
  'change-this-to-a-secure-random-secret-key',
  'replace-with-a-random-secret-key-32-chars',
]);

/**
 * Uses JWT_SECRET from the environment if it is a real secret. Otherwise
 * generates a random one on first start and keeps it in the data directory,
 * so sessions survive restarts without anyone having to configure anything.
 */
function resolveJwtSecret(): string {
  const fromEnv = process.env.JWT_SECRET?.trim();
  if (fromEnv && !KNOWN_DEFAULT_SECRETS.has(fromEnv) && fromEnv.length >= 16) {
    return fromEnv;
  }

  const dataDir = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
  const secretFile = path.join(dataDir, '.jwt_secret');
  try {
    const existing = fs.readFileSync(secretFile, 'utf-8').trim();
    if (existing.length >= 32) return existing;
  } catch {
    // Not created yet
  }

  const generated = crypto.randomBytes(48).toString('hex');
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(secretFile, generated, { mode: 0o600 });
    console.log(`[WoL Manager] No custom JWT_SECRET set - generated a random one in ${secretFile}`);
  } catch (err) {
    console.warn('[WoL Manager] Could not persist generated JWT secret; sessions will reset on restart:', err);
  }
  return generated;
}

const JWT_SECRET = resolveJwtSecret();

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
    // Honour the "Session timeout" setting (was hard-coded to 30 days)
    { expiresIn: `${Math.max(1, getAllSettings().session_timeout_hours || 72)}h` }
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
