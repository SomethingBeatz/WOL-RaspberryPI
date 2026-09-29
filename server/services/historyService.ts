import { db } from '../db/database.js';
import { WakeEvent } from '../../src/types/index.js';

export function addWakeEvent(
  deviceId: number,
  deviceName: string,
  result: 'SUCCESS' | 'TIMEOUT' | 'FAILED',
  responseTimeMs: number | null,
  sourceIp: string,
  notes = ''
): WakeEvent {
  const timestamp = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO wake_events (device_id, device_name, timestamp, result, response_time_ms, source_ip, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const runResult = stmt.run(deviceId, deviceName, timestamp, result, responseTimeMs, sourceIp, notes);
  const id = Number(runResult.lastInsertRowid);

  return {
    id,
    device_id: deviceId,
    device_name: deviceName,
    timestamp,
    result,
    response_time_ms: responseTimeMs,
    source_ip: sourceIp,
    notes,
  };
}

export function getWakeEvents(limit = 100): WakeEvent[] {
  const rows = db.prepare(`
    SELECT id, device_id, device_name, timestamp, result, response_time_ms, source_ip, notes
    FROM wake_events
    ORDER BY id DESC
    LIMIT ?
  `).all(limit) as unknown as WakeEvent[];

  return rows;
}

export function clearWakeEvents(): void {
  db.exec('DELETE FROM wake_events;');
}
