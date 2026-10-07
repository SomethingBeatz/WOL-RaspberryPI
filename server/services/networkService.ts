import os from 'node:os';
import net from 'node:net';
import { execFile } from 'node:child_process';
import fs from 'node:fs';

export interface ConnectivityResult {
  online: boolean;
  latencyMs?: number;
  method: 'tcp' | 'icmp' | 'arp' | 'none';
  detail?: string;
}

export interface NetworkInterfaceDetail {
  name: string;
  ip: string;
  netmask: string;
  broadcast: string;
  mac: string;
  internal: boolean;
}

/**
 * Validates whether a string is a valid IPv4 address.
 */
export function isValidIPv4(ip: string): boolean {
  if (!ip || typeof ip !== 'string') return false;
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => {
    if (!/^\d+$/.test(part)) return false;
    const num = parseInt(part, 10);
    return num >= 0 && num <= 255 && (part === '0' || !part.startsWith('0'));
  });
}

/**
 * Calculates the directed broadcast address for an IPv4 address and netmask.
 * Example: 192.168.1.50 with 255.255.255.0 -> 192.168.1.255
 */
export function calculateBroadcastAddress(ip: string, netmask: string): string {
  try {
    const ipParts = ip.split('.').map(Number);
    const maskParts = netmask.split('.').map(Number);
    const bcastParts = ipParts.map((part, i) => (part | (~maskParts[i] & 255)) >>> 0);
    return bcastParts.join('.');
  } catch {
    return '255.255.255.255';
  }
}

/**
 * Discovers local network interfaces and computes their broadcast addresses.
 */
export function getAvailableNetworkInterfaces(): NetworkInterfaceDetail[] {
  const interfaces = os.networkInterfaces();
  const list: NetworkInterfaceDetail[] = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family === 'IPv4') {
        const broadcast = calculateBroadcastAddress(addr.address, addr.netmask);
        list.push({
          name,
          ip: addr.address,
          netmask: addr.netmask,
          broadcast,
          mac: addr.mac,
          internal: addr.internal,
        });
      }
    }
  }

  return list;
}

/**
 * Probes a host using TCP socket connection.
 * Note: If ECONNREFUSED is returned, the host's TCP/IP stack is alive and sent a RST packet!
 */
export async function checkTcp(ip: string, port: number, timeoutMs = 700): Promise<{ online: boolean; latencyMs: number; status: string }> {
  return new Promise((resolve) => {
    const start = performance.now();
    const socket = new net.Socket();
    let isDone = false;

    const finalize = (online: boolean, status: string) => {
      if (isDone) return;
      isDone = true;
      socket.destroy();
      const latencyMs = Math.round(performance.now() - start);
      resolve({ online, latencyMs, status });
    };

    socket.setTimeout(timeoutMs);

    socket.on('connect', () => {
      finalize(true, 'connected');
    });

    socket.on('timeout', () => {
      finalize(false, 'timeout');
    });

    socket.on('error', (err: any) => {
      // ECONNREFUSED means the host actively replied with a TCP RST, which proves it is ON!
      if (err.code === 'ECONNREFUSED') {
        finalize(true, 'refused_alive');
      } else {
        finalize(false, err.code || err.message);
      }
    });

    try {
      socket.connect(port, ip);
    } catch (err: any) {
      finalize(false, err.message);
    }
  });
}

/**
 * Normalizes a MAC address string to standard format: AA:BB:CC:DD:EE:FF
 */
export function normalizeMac(mac: string): string {
  const clean = (mac || '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  if (clean.length !== 12) return mac.toUpperCase();
  const parts: string[] = [];
  for (let i = 0; i < 12; i += 2) {
    parts.push(clean.substring(i, i + 2));
  }
  return parts.join(':');
}

export interface ArpEntry {
  ip: string;
  mac: string;
  iface: string;
}

/**
 * Reads the host Linux ARP table (/proc/net/arp).
 */
export function getArpEntries(): ArpEntry[] {
  const entries: ArpEntry[] = [];
  try {
    if (fs.existsSync('/proc/net/arp')) {
      const arpData = fs.readFileSync('/proc/net/arp', 'utf-8');
      const lines = arpData.split('\n').slice(1); // skip header
      for (const line of lines) {
        const parts = line.trim().split(/\s+/);
        if (parts.length >= 6) {
          const ip = parts[0];
          const flags = parts[2];
          const mac = normalizeMac(parts[3]);
          const iface = parts[5];
          // Flags: 0x0 or 0 = incomplete (unreachable), 0x2 = complete
          if (flags !== '0x0' && flags !== '0' && mac !== '00:00:00:00:00:00' && isValidIPv4(ip)) {
            entries.push({ ip, mac, iface });
          }
        }
      }
    }
  } catch {
    // Non-linux or permission error
  }
  return entries;
}

/**
 * Checks Linux ARP cache (/proc/net/arp) to see if the device was recently reachable.
 */
export function checkArpTable(ip: string, targetMac?: string): boolean {
  const entries = getArpEntries();
  const normTarget = targetMac ? normalizeMac(targetMac) : undefined;
  return entries.some((e) => e.ip === ip && (!normTarget || e.mac === normTarget));
}

/**
 * Automatically discovers the current dynamic IP address for a given MAC address.
 * 1. Checks current ARP table in memory.
 * 2. If not found, sends a rapid broadcast ping on local interfaces to refresh ARP cache.
 * 3. Re-reads ARP table and returns the matched IP.
 */
export async function resolveIpFromMac(mac: string, broadcastAddress = '255.255.255.255'): Promise<string | null> {
  const normMac = normalizeMac(mac);
  if (!normMac || normMac.replace(/[^0-9A-F]/g, '').length !== 12) return null;

  // 1. Immediate check in existing ARP table
  const initial = getArpEntries().find((e) => e.mac === normMac);
  if (initial) return initial.ip;

  // 2. Trigger a rapid broadcast ping to awaken ARP responses on the LAN
  try {
    const isLinux = process.platform === 'linux';
    const pingCmd = 'ping';
    const args = isLinux
      ? ['-c', '1', '-w', '1', '-b', broadcastAddress]
      : ['-c', '1', '-W', '1', broadcastAddress];

    await new Promise<void>((resolve) => {
      execFile(pingCmd, args, { timeout: 1200 }, () => resolve());
    });
  } catch {
    // Ping broadcast error is non-fatal
  }

  // 3. Wait a moment for network switch & kernel ARP table to update
  await new Promise((resolve) => setTimeout(resolve, 300));

  // 4. Re-check ARP table
  const refreshed = getArpEntries().find((e) => e.mac === normMac);
  return refreshed ? refreshed.ip : null;
}

/**
 * Scans local network for active neighbors and returns discovered devices.
 */
export async function scanLocalNetwork(): Promise<Array<{ ip: string; mac: string; iface: string }>> {
  // First send ping to populate ARP cache if broadcast is available
  const ifaces = getAvailableNetworkInterfaces().filter((i) => !i.internal);
  for (const iface of ifaces) {
    if (iface.broadcast && iface.broadcast !== '255.255.255.255') {
      try {
        await new Promise<void>((resolve) => {
          execFile('ping', ['-c', '1', '-w', '1', '-b', iface.broadcast], { timeout: 1000 }, () => resolve());
        });
      } catch {
        // ignore
      }
    }
  }

  await new Promise((resolve) => setTimeout(resolve, 350));
  return getArpEntries();
}

/**
 * Runs ICMP ping safely via execFile (guaranteed no shell injection).
 */
export async function checkPing(ip: string, timeoutSec = 1): Promise<{ online: boolean; latencyMs?: number }> {
  if (!isValidIPv4(ip)) {
    return { online: false };
  }

  const isWin = process.platform === 'win32';
  const pingCmd = 'ping';
  const args = isWin
    ? ['-n', '1', '-w', String(timeoutSec * 1000), ip]
    : ['-c', '1', '-W', String(timeoutSec), ip];

  return new Promise((resolve) => {
    const start = performance.now();
    execFile(pingCmd, args, { timeout: (timeoutSec + 1) * 1000 }, (error, stdout, stderr) => {
      const output = `${stdout || ''} ${stderr || ''}`;
      const latencyMs = Math.round(performance.now() - start);

      // Verify that this is not an unreachable error response
      const lower = output.toLowerCase();
      const isUnreachable =
        lower.includes('destination host unreachable') ||
        lower.includes('destination net unreachable') ||
        lower.includes('100% packet loss') ||
        lower.includes('100% loss') ||
        lower.includes('0 received') ||
        lower.includes('0 packets received') ||
        lower.includes('request timed out') ||
        lower.includes('unknown host') ||
        lower.includes('transmit failed');

      const isReceived =
        (output.includes('bytes from') || output.includes('Reply from')) &&
        !isUnreachable;

      if (!error && isReceived) {
        const match = output.match(/time[=<]([\d.]+)\s*ms/i);
        const parsedLatency = match ? Math.round(parseFloat(match[1])) : latencyMs;
        resolve({ online: true, latencyMs: parsedLatency });
      } else {
        resolve({ online: false });
      }
    });
  });
}

/**
 * Multi-layer connectivity check:
 * 1. Probes ICMP ping
 * 2. Probes common TCP ports (445 SMB for Windows, 3389 RDP, 22 SSH, 80 HTTP, 8080)
 * 
 * NOTE: We deliberately DO NOT use the Linux ARP cache (/proc/net/arp) to declare a device
 * "online". The Linux kernel retains stale ARP entries for up to 20-30 minutes after a device
 * shuts down. Only active network responses prove a host is currently powered on!
 */
export async function testDeviceConnectivity(ip: string, mac?: string): Promise<ConnectivityResult> {
  if (!isValidIPv4(ip)) {
    return { online: false, method: 'none', detail: 'Invalid or missing IP address' };
  }

  // 1. Try ICMP Ping (standard network reachability test)
  const pingResult = await checkPing(ip, 1);
  if (pingResult.online) {
    return {
      online: true,
      latencyMs: pingResult.latencyMs,
      method: 'icmp',
      detail: 'ICMP echo reply received',
    };
  }

  // 2. Check TCP ports (in case ICMP is blocked by Windows Firewall)
  // 445 = Windows SMB / File Sharing (open on almost all Windows PCs)
  // 3389 = Remote Desktop
  // 22 = SSH (Linux / Pi / Server)
  // 80 = Web
  // 8080 = Alt Web
  const candidatePorts = [445, 3389, 22, 80, 8080];
  for (const port of candidatePorts) {
    const tcpResult = await checkTcp(ip, port, 500);
    if (tcpResult.online) {
      return {
        online: true,
        latencyMs: tcpResult.latencyMs,
        method: 'tcp',
        detail: `TCP port ${port} responded (${tcpResult.status})`,
      };
    }
  }

  // Both ICMP and TCP failed: the device is definitely OFFLINE
  return {
    online: false,
    method: 'none',
    detail: 'No response to ICMP ping or TCP probes',
  };
}
