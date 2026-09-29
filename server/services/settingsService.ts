import { db } from '../db/database.js';
import { AppSettings } from '../../src/types/index.js';

export function getAllSettings(): AppSettings {
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.key] = row.value;
  }

  return {
    network_interface: map.network_interface || 'auto',
    broadcast_address: map.broadcast_address || '255.255.255.255',
    default_wol_port: parseInt(map.default_wol_port || '9', 10),
    polling_interval_sec: parseInt(map.polling_interval_sec || '3', 10),
    online_timeout_sec: parseInt(map.online_timeout_sec || '60', 10),
    session_timeout_hours: parseInt(map.session_timeout_hours || '72', 10),
    app_name: map.app_name || 'WoL Manager',
    timezone: map.timezone || 'UTC',
    log_level: (map.log_level as AppSettings['log_level']) || 'info',
  };
}

export function updateSettings(settings: Partial<AppSettings>): AppSettings {
  const updateStmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');

  if (settings.network_interface !== undefined) updateStmt.run('network_interface', String(settings.network_interface));
  if (settings.broadcast_address !== undefined) updateStmt.run('broadcast_address', String(settings.broadcast_address));
  if (settings.default_wol_port !== undefined) updateStmt.run('default_wol_port', String(settings.default_wol_port));
  if (settings.polling_interval_sec !== undefined) updateStmt.run('polling_interval_sec', String(settings.polling_interval_sec));
  if (settings.online_timeout_sec !== undefined) updateStmt.run('online_timeout_sec', String(settings.online_timeout_sec));
  if (settings.session_timeout_hours !== undefined) updateStmt.run('session_timeout_hours', String(settings.session_timeout_hours));
  if (settings.app_name !== undefined) updateStmt.run('app_name', String(settings.app_name));
  if (settings.timezone !== undefined) updateStmt.run('timezone', String(settings.timezone));
  if (settings.log_level !== undefined) updateStmt.run('log_level', String(settings.log_level));

  return getAllSettings();
}
