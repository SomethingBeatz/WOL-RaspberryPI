import { test, describe } from 'node:test';
import assert from 'node:assert';
import { 
  normalizeMacAddress, 
  createMagicPacket, 
  sendMagicPacket 
} from '../server/services/wolService.js';

describe('Wake-on-LAN Core Services', () => {
  test('Normalizes valid MAC addresses in various common notations', () => {
    // Standard colon notation
    assert.strictEqual(normalizeMacAddress('AA:BB:CC:DD:EE:FF'), 'AA:BB:CC:DD:EE:FF');
    // Lowercase with colons
    assert.strictEqual(normalizeMacAddress('aa:bb:cc:dd:ee:ff'), 'AA:BB:CC:DD:EE:FF');
    // Hyphen notation (common in Windows)
    assert.strictEqual(normalizeMacAddress('AA-BB-CC-DD-EE-FF'), 'AA:BB:CC:DD:EE:FF');
    // Dot notation (common in Cisco)
    assert.strictEqual(normalizeMacAddress('aabb.ccdd.eeff'), 'AA:BB:CC:DD:EE:FF');
    // Continuous hex
    assert.strictEqual(normalizeMacAddress('AABBCCDDEEFF'), 'AA:BB:CC:DD:EE:FF');
  });

  test('Rejects invalid MAC addresses', () => {
    // Too short
    assert.throws(() => normalizeMacAddress('AA:BB:CC:DD:EE'), /Invalid MAC address format/);
    // Too long
    assert.throws(() => normalizeMacAddress('AA:BB:CC:DD:EE:FF:11'), /Invalid MAC address format/);
    // Non-hex characters
    assert.throws(() => normalizeMacAddress('GG:BB:CC:DD:EE:FF'), /Invalid MAC address format/);
    // Empty
    assert.throws(() => normalizeMacAddress(''), /MAC address is required/);
  });

  test('Constructs compliant 102-byte Wake-on-LAN Magic Packet', () => {
    const mac = '00:11:22:33:44:55';
    const packet = createMagicPacket(mac);

    // Standard requirement: Magic packet must be exactly 102 bytes
    assert.strictEqual(packet.length, 102);

    // First 6 bytes must be 0xFF
    for (let i = 0; i < 6; i++) {
      assert.strictEqual(packet[i], 0xff, `Byte ${i} must be 0xFF`);
    }

    // Followed by 16 repetitions of the target MAC (6 bytes each = 96 bytes)
    const expectedMacBytes = [0x00, 0x11, 0x22, 0x33, 0x44, 0x55];
    let offset = 6;

    for (let rep = 0; rep < 16; rep++) {
      for (let b = 0; b < 6; b++) {
        assert.strictEqual(
          packet[offset++],
          expectedMacBytes[b],
          `Mismatch at repetition ${rep}, byte ${b}`
        );
      }
    }

    // Ensure offset reached the end of the packet exactly
    assert.strictEqual(offset, 102);
  });

  test('Dispatches UDP packet with custom port without error', async () => {
    // Test transmission to loopback on custom port 9999
    const result = await sendMagicPacket({
      macAddress: '12:34:56:78:9A:BC',
      broadcastAddress: '127.0.0.1',
      port: 9999,
    });

    assert.strictEqual(result.success, true);
    assert.strictEqual(result.macAddress, '12:34:56:78:9A:BC');
    assert.strictEqual(result.port, 9999);
    assert.strictEqual(result.packetBytes, 102);
  });
});
