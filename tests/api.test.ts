import { test, describe } from 'node:test';
import assert from 'node:assert';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { isValidIPv4 } from '../server/services/networkService.js';
import { checkRateLimit, resetRateLimit } from '../server/services/authService.js';

describe('Security & Validation Tests', () => {
  test('Strictly validates IPv4 addresses', () => {
    assert.strictEqual(isValidIPv4('192.168.1.1'), true);
    assert.strictEqual(isValidIPv4('10.0.0.254'), true);
    assert.strictEqual(isValidIPv4('255.255.255.255'), true);
    assert.strictEqual(isValidIPv4('127.0.0.1'), true);

    // Invalid IP formats
    assert.strictEqual(isValidIPv4('192.168.1.256'), false);
    assert.strictEqual(isValidIPv4('192.168.1'), false);
    assert.strictEqual(isValidIPv4('192.168.1.1.1'), false);
    assert.strictEqual(isValidIPv4('192.168.01.1'), false); // leading zero rejected
    assert.strictEqual(isValidIPv4('abc.def.ghi.jkl'), false);
    assert.strictEqual(isValidIPv4('; rm -rf /;'), false); // injection attempt rejected
  });

  test('Hashes passwords securely with bcrypt and verifies matches', () => {
    const rawPass = 'SecretP@ssw0rd!2026';
    const salt = bcrypt.genSaltSync(10);
    const hash = bcrypt.hashSync(rawPass, salt);

    assert.notStrictEqual(hash, rawPass);
    assert.strictEqual(hash.startsWith('$2a$') || hash.startsWith('$2b$'), true);

    // Verify correct match
    assert.strictEqual(bcrypt.compareSync(rawPass, hash), true);

    // Verify incorrect match fails
    assert.strictEqual(bcrypt.compareSync('WrongPassword', hash), false);
  });

  test('Generates and verifies signed session JWT tokens', () => {
    const secret = 'test-token-secret-key';
    const payload = { id: 42, username: 'admin' };
    const token = jwt.sign(payload, secret, { expiresIn: '1h' });

    const decoded = jwt.verify(token, secret) as any;
    assert.strictEqual(decoded.id, 42);
    assert.strictEqual(decoded.username, 'admin');

    // Tampered token fails
    assert.throws(() => {
      jwt.verify(token + 'tampered', secret);
    });
  });

  test('Applies rate limiting on repeated attempts', () => {
    const testIp = '10.99.88.77';
    resetRateLimit(testIp);

    // First 10 attempts allowed
    for (let i = 0; i < 10; i++) {
      assert.strictEqual(checkRateLimit(testIp), true);
    }

    // 11th attempt must be blocked
    assert.strictEqual(checkRateLimit(testIp), false);

    // Resetting unblocks
    resetRateLimit(testIp);
    assert.strictEqual(checkRateLimit(testIp), true);
  });
});
