import { db } from '../db/database.js';
import { Device, DeviceStatus, DeviceType } from '../../src/types/index.js';
import { normalizeMacAddress } from './wolService.js';
import { isValidIPv4 } from './networkService.js';

export interface CreateDeviceInput {
  name: string;
  mac_address: string;
  ip_address?: string;
  description?: string;
  device_type?: DeviceType;
  broadcast_address?: string;
  wol_port?: number;
  enabled?: boolean;
}

export interface UpdateDeviceInput extends Partial<CreateDeviceInput> {
  status?: DeviceStatus;
}

function mapRow(row: any): Device {
  return {
    id: row.id,
    name: row.name,
    mac_address: row.mac_address,
    ip_address: row.ip_address || '',
    description: row.description || '',
    device_type: (row.device_type as DeviceType) || 'desktop',
    broadcast_address: row.broadcast_address || '255.255.255.255',
    wol_port: Number(row.wol_port || 9),
    enabled: Boolean(row.enabled),
    created_at: row.created_at,
    updated_at: row.updated_at,
    last_seen: row.last_seen || null,
    status: (row.status as DeviceStatus) || 'UNKNOWN',
  };
}

export function getAllDevices(): Device[] {
  const rows = db.prepare('SELECT * FROM devices ORDER BY enabled DESC, name ASC').all();
  return rows.map(mapRow);
}

export function getDeviceById(id: number): Device | null {
  const row = db.prepare('SELECT * FROM devices WHERE id = ?').get(id);
  if (!row) return null;
  return mapRow(row);
}

export function createDevice(input: CreateDeviceInput): Device {
  if (!input.name || input.name.trim().length === 0) {
    throw new Error('Device name is required');
  }

  const normalizedMac = normalizeMacAddress(input.mac_address);

  if (input.ip_address && input.ip_address.trim() !== '') {
    if (!isValidIPv4(input.ip_address.trim())) {
      throw new Error(`Invalid IP address format: "${input.ip_address}"`);
    }
  }

  const broadcast = input.broadcast_address?.trim() || '255.255.255.255';
  if (broadcast !== '255.255.255.255' && !isValidIPv4(broadcast)) {
    throw new Error(`Invalid broadcast address: "${broadcast}"`);
  }

  const port = input.wol_port ? Number(input.wol_port) : 9;
  if (isNaN(port) || port < 1 || port > 65535) {
    throw new Error('WoL port must be between 1 and 65535');
  }

  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO devices (
      name, mac_address, ip_address, description, device_type, broadcast_address, wol_port, enabled, created_at, updated_at, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    input.name.trim(),
    normalizedMac,
    input.ip_address?.trim() || '',
    input.description?.trim() || '',
    input.device_type || 'desktop',
    broadcast,
    port,
    input.enabled !== false ? 1 : 0,
    now,
    now,
    'UNKNOWN'
  );

  return getDeviceById(Number(result.lastInsertRowid))!;
}

export function updateDevice(id: number, input: UpdateDeviceInput): Device {
  const existing = getDeviceById(id);
  if (!existing) {
    throw new Error(`Device with ID ${id} not found`);
  }

  let normalizedMac = existing.mac_address;
  if (input.mac_address !== undefined) {
    normalizedMac = normalizeMacAddress(input.mac_address);
  }

  let ip = existing.ip_address;
  if (input.ip_address !== undefined) {
    if (input.ip_address.trim() !== '' && !isValidIPv4(input.ip_address.trim())) {
      throw new Error(`Invalid IP address format: "${input.ip_address}"`);
    }
    ip = input.ip_address.trim();
  }

  let broadcast = existing.broadcast_address;
  if (input.broadcast_address !== undefined) {
    const b = input.broadcast_address.trim();
    if (b !== '255.255.255.255' && !isValidIPv4(b)) {
      throw new Error(`Invalid broadcast address: "${b}"`);
    }
    broadcast = b;
  }

  let port = existing.wol_port;
  if (input.wol_port !== undefined) {
    const p = Number(input.wol_port);
    if (isNaN(p) || p < 1 || p > 65535) {
      throw new Error('WoL port must be between 1 and 65535');
    }
    port = p;
  }

  const now = new Date().toISOString();
  const name = input.name !== undefined ? input.name.trim() : existing.name;
  const description = input.description !== undefined ? input.description.trim() : existing.description;
  const deviceType = input.device_type !== undefined ? input.device_type : existing.device_type;
  const enabled = input.enabled !== undefined ? (input.enabled ? 1 : 0) : (existing.enabled ? 1 : 0);
  const status = input.status !== undefined ? input.status : existing.status;

  db.prepare(`
    UPDATE devices SET
      name = ?,
      mac_address = ?,
      ip_address = ?,
      description = ?,
      device_type = ?,
      broadcast_address = ?,
      wol_port = ?,
      enabled = ?,
      status = ?,
      updated_at = ?
    WHERE id = ?
  `).run(
    name,
    normalizedMac,
    ip,
    description,
    deviceType,
    broadcast,
    port,
    enabled,
    status,
    now,
    id
  );

  return getDeviceById(id)!;
}

export function updateDeviceStatus(id: number, status: DeviceStatus, lastSeen?: string): void {
  if (lastSeen) {
    db.prepare('UPDATE devices SET status = ?, last_seen = ? WHERE id = ?').run(status, lastSeen, id);
  } else {
    db.prepare('UPDATE devices SET status = ? WHERE id = ?').run(status, id);
  }
}

export function deleteDevice(id: number): boolean {
  const res = db.prepare('DELETE FROM devices WHERE id = ?').run(id);
  return res.changes > 0;
}
