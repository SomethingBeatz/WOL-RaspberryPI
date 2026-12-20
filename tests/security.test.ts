import { test, describe } from 'node:test';
import assert from 'node:assert';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

// Isolate this test's data dir before the services load
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wol-test-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'wol.db');
process.env.JWT_SECRET = 'change-this-to-a-secure-random-secret-key'; // public placeholder

const { getClientIp } = await import('../server/routes/clientIp.js');
const jwt = (await import('jsonwebtoken')).default;
const { initDatabase } = await import('../server/db/database.js');
initDatabase();
const { setupInitialAdmin, login, verifyToken } = await import('../server/services/authService.js');

const fakeReq = (remote: string, xff?: string) =>
  ({ headers: xff ? { 'x-forwarded-for': xff } : {}, socket: { remoteAddress: remote } }) as any;

describe('Security hardening', () => {
  test('Ignores spoofed X-Forwarded-For unless TRUST_PROXY=true', () => {
    delete process.env.TRUST_PROXY;
    assert.strictEqual(getClientIp(fakeReq('::ffff:192.168.1.50', '1.2.3.4')), '192.168.1.50');
    process.env.TRUST_PROXY = 'true';
    assert.strictEqual(getClientIp(fakeReq('192.168.1.2', '10.0.0.9, 192.168.1.2')), '10.0.0.9');
    delete process.env.TRUST_PROXY;
  });

  test('Never signs sessions with the public placeholder secret', () => {
    setupInitialAdmin('admin', 'password123');
    const { token } = login('admin', 'password123');
    assert.ok(verifyToken(token));
    assert.throws(() => jwt.verify(token, 'change-this-to-a-secure-random-secret-key'));
    const forged = jwt.sign({ id: 1, username: 'admin' }, 'change-this-to-a-secure-random-secret-key');
    assert.strictEqual(verifyToken(forged), null);
    assert.ok(fs.readFileSync(path.join(tmp, '.jwt_secret'), 'utf-8').length >= 32);
  });
});
