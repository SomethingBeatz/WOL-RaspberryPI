import dgram from 'node:dgram';

export interface WolSendOptions {
  macAddress: string;
  broadcastAddress?: string;
  port?: number;
  bindAddress?: string;
}

export interface WolResult {
  success: boolean;
  macAddress: string;
  broadcastAddress: string;
  port: number;
  packetBytes: number;
  error?: string;
}

/**
 * Validates and normalizes a MAC address string.
 * Supports:
 * - AA:BB:CC:DD:EE:FF
 * - AA-BB-CC-DD-EE-FF
 * - AABBCCDDEEFF
 * Returns canonical format: AA:BB:CC:DD:EE:FF or throws error.
 */
export function normalizeMacAddress(mac: string): string {
  if (!mac || typeof mac !== 'string') {
    throw new Error('MAC address is required');
  }

  // Remove all colons, hyphens, dots, and whitespace
  const clean = mac.replace(/[:\-.\s]/g, '').trim().toUpperCase();

  if (clean.length !== 12 || !/^[0-9A-F]{12}$/.test(clean)) {
    throw new Error(`Invalid MAC address format: "${mac}". Must contain 12 hexadecimal characters.`);
  }

  // Format into standard AA:BB:CC:DD:EE:FF
  const pairs: string[] = [];
  for (let i = 0; i < 12; i += 2) {
    pairs.push(clean.substring(i, i + 2));
  }
  return pairs.join(':');
}

/**
 * Builds the standard Wake-on-LAN Magic Packet (102 bytes).
 * Structure: 6 bytes of 0xFF followed by the 6-byte target MAC repeated 16 times.
 */
export function createMagicPacket(mac: string): Buffer {
  const normalized = normalizeMacAddress(mac);
  const macBytes = normalized.split(':').map((hex) => parseInt(hex, 16));

  const magicPacket = Buffer.alloc(102);

  // First 6 bytes are 0xFF
  for (let i = 0; i < 6; i++) {
    magicPacket[i] = 0xff;
  }

  // Followed by 16 repetitions of the target MAC address
  let offset = 6;
  for (let rep = 0; rep < 16; rep++) {
    for (let byte = 0; byte < 6; byte++) {
      magicPacket[offset++] = macBytes[byte];
    }
  }

  return magicPacket;
}

/**
 * Sends a Wake-on-LAN magic packet over UDP broadcast.
 */
export async function sendMagicPacket(options: WolSendOptions): Promise<WolResult> {
  const {
    macAddress,
    broadcastAddress = '255.255.255.255',
    port = 9,
    bindAddress,
  } = options;

  const normalizedMac = normalizeMacAddress(macAddress);
  const packet = createMagicPacket(normalizedMac);

  return new Promise((resolve) => {
    const socket = dgram.createSocket({
      type: 'udp4',
      reuseAddr: true,
    });

    const finish = (result: WolResult) => {
      try {
        socket.close();
      } catch {
        // Socket already closed
      }
      resolve(result);
    };

    socket.on('error', (err) => {
      finish({
        success: false,
        macAddress: normalizedMac,
        broadcastAddress,
        port,
        packetBytes: packet.length,
        error: err.message,
      });
    });

    const sendPacket = () => {
      socket.setBroadcast(true);

      socket.send(packet, 0, packet.length, port, broadcastAddress, (err) => {
        if (err) {
          finish({
            success: false,
            macAddress: normalizedMac,
            broadcastAddress,
            port,
            packetBytes: packet.length,
            error: err.message,
          });
        } else {
          finish({
            success: true,
            macAddress: normalizedMac,
            broadcastAddress,
            port,
            packetBytes: packet.length,
          });
        }
      });
    };

    if (bindAddress && bindAddress !== 'auto' && bindAddress !== '0.0.0.0') {
      socket.bind(0, bindAddress, () => {
        sendPacket();
      });
    } else {
      socket.bind(0, () => {
        sendPacket();
      });
    }
  });
}
