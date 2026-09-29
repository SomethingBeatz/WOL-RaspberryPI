import { test, describe } from 'node:test';
import assert from 'node:assert';
import { DatabaseSync } from 'node:sqlite';
import { 
  normalizeMacAddress 
} from '../server/services/wolService.js';

describe('Database and Entity Persistence', () => {
  test('Creates in-memory SQLite schema and persists devices properly', () => {
    const memDb = new DatabaseSync(':memory:');

    // Create table matching server schema
    memDb.exec(`
      CREATE TABLE devices (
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

    // Insert device
    const now = new Date().toISOString();
    const insertStmt = memDb.prepare(`
      INSERT INTO devices (
        name, mac_address, ip_address, description, device_type, broadcast_address, wol_port, enabled, created_at, updated_at, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const runRes = insertStmt.run(
      'Test Gaming PC',
      'AA:BB:CC:DD:EE:FF',
      '192.168.1.100',
      'High-end rig',
      'gaming_pc',
      '192.168.1.255',
      9,
      1,
      now,
      now,
      'OFFLINE'
    );

    const insertedId = Number(runRes.lastInsertRowid);
    assert.strictEqual(insertedId, 1);

    // Retrieve device
    const row = memDb.prepare('SELECT * FROM devices WHERE id = ?').get(1) as any;
    assert.ok(row);
    assert.strictEqual(row.name, 'Test Gaming PC');
    assert.strictEqual(row.mac_address, 'AA:BB:CC:DD:EE:FF');
    assert.strictEqual(row.ip_address, '192.168.1.100');
    assert.strictEqual(row.wol_port, 9);
    assert.strictEqual(row.enabled, 1);

    // Update status
    memDb.prepare('UPDATE devices SET status = ?, last_seen = ? WHERE id = ?').run('ONLINE', now, 1);
    const updatedRow = memDb.prepare('SELECT status, last_seen FROM devices WHERE id = ?').get(1) as any;
    assert.strictEqual(updatedRow.status, 'ONLINE');
    assert.strictEqual(updatedRow.last_seen, now);

    // Delete device
    memDb.prepare('DELETE FROM devices WHERE id = ?').run(1);
    const deletedRow = memDb.prepare('SELECT * FROM devices WHERE id = ?').get(1);
    assert.strictEqual(deletedRow, undefined);
  });

  test('Persists Wake-on-LAN history events', () => {
    const memDb = new DatabaseSync(':memory:');

    memDb.exec(`
      CREATE TABLE wake_events (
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

    const now = new Date().toISOString();
    memDb.prepare(`
      INSERT INTO wake_events (device_id, device_name, timestamp, result, response_time_ms, source_ip, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(1, 'Gaming PC', now, 'SUCCESS', 24000, '192.168.1.25', 'Boot detected after 24s');

    const event = memDb.prepare('SELECT * FROM wake_events WHERE id = 1').get() as any;
    assert.ok(event);
    assert.strictEqual(event.device_name, 'Gaming PC');
    assert.strictEqual(event.result, 'SUCCESS');
    assert.strictEqual(event.response_time_ms, 24000);
    assert.strictEqual(event.source_ip, '192.168.1.25');
  });
});
