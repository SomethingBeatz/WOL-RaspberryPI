import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

// Store SQLite in persistent data directory
const DATA_DIR = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
try {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
} catch (err) {
  console.warn('[WoL Manager] Warning creating data directory:', err);
}

const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'wol.db');

let dbInstance: DatabaseSync;
try {
  dbInstance = new DatabaseSync(DB_PATH);
} catch (err) {
  console.error(`[WoL Manager] Could not write to ${DB_PATH}, attempting fallback in current directory:`, err);
  try {
    dbInstance = new DatabaseSync(path.resolve(process.cwd(), 'wol.db'));
  } catch (err2) {
    console.error('[WoL Manager] Fatal: Failed to initialize SQLite database:', err2);
    throw err2;
  }
}

export const db = dbInstance;

// Enable WAL mode for better concurrent performance on Raspberry Pi
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA synchronous = NORMAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase() {
  // Devices table
  db.exec(`
    CREATE TABLE IF NOT EXISTS devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      mac_address TEXT NOT NULL,
      ip_address TEXT DEFAULT '',
      description TEXT DEFAULT '',
      device_type TEXT DEFAULT 'desktop',
      broadcast_address TEXT DEFAULT '255.255.255.255',
      wol_port INTEGER DEFAULT 9,
      enabled INTEGER DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_seen TEXT,
      status TEXT DEFAULT 'UNKNOWN'
    );
  `);

  // Wake events history table
  db.exec(`
    CREATE TABLE IF NOT EXISTS wake_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id INTEGER NOT NULL,
      device_name TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      result TEXT NOT NULL,
      response_time_ms INTEGER,
      source_ip TEXT DEFAULT '127.0.0.1',
      notes TEXT DEFAULT ''
    );
  `);

  // Application settings table
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Users table for local credentials
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      last_login TEXT
    );
  `);

  // Seed default settings if empty
  const defaultSettings: Record<string, string> = {
    network_interface: 'auto',
    broadcast_address: '255.255.255.255',
    default_wol_port: '9',
    polling_interval_sec: '3',
    online_timeout_sec: '60',
    session_timeout_hours: '72',
    app_name: 'WoL Manager',
    timezone: 'UTC',
    log_level: 'info',
  };

  const getSettingStmt = db.prepare('SELECT value FROM settings WHERE key = ?');
  const insertSettingStmt = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');

  for (const [key, value] of Object.entries(defaultSettings)) {
    const existing = getSettingStmt.get(key);
    if (!existing) {
      insertSettingStmt.run(key, value);
    }
  }

  // Seed initial sample device if device table is completely empty
  const deviceCountRow = db.prepare('SELECT COUNT(*) as count FROM devices').get() as { count: number };
  if (deviceCountRow && deviceCountRow.count === 0) {
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO devices (
        name, mac_address, ip_address, description, device_type, broadcast_address, wol_port, enabled, created_at, updated_at, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'Gaming PC',
      'AA:BB:CC:DD:EE:FF',
      '192.168.1.50',
      'Windows 11 Custom Rig (WoL enabled in BIOS & NIC)',
      'gaming_pc',
      '255.255.255.255',
      9,
      1,
      now,
      now,
      'OFFLINE'
    );
  }
}

export function getDatabasePath(): string {
  return DB_PATH;
}
