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
 * Checks Linux ARP cache (/proc/net/arp) to see if the device was recently reachable.
 */
export function checkArpTable(ip: string, targetMac?: string): boolean {
  try {
    if (!fs.existsSync('/proc/net/arp')) return false;
    const arpData = fs.readFileSync('/proc/net/arp', 'utf-8');
    const lines = arpData.split('\n').slice(1); // skip header
    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 4) {
        const tableIp = parts[0];
        const tableMac = parts[3].toUpperCase();
        if (tableIp === ip && tableMac !== '00:00:00:00:00:00') {
          if (!targetMac || tableMac === targetMac.toUpperCase()) {
            return true;
          }
        }
      }
    }
  } catch {
    // Non-linux or permission error
  }
  return false;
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
    execFile(pingCmd, args, { timeout: (timeoutSec + 1) * 1000 }, (error, stdout) => {
      const latencyMs = Math.round(performance.now() - start);
      if (!error) {
        // Parse latency from ping output if possible
        const match = stdout.match(/time[=<]([\d.]+)\s*ms/i);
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
 * 1. Probes common TCP ports (445 SMB for Windows, 3389 RDP, 22 SSH, 80 HTTP, 8080)
 * 2. Runs ICMP ping
 * 3. Inspects Linux ARP table
 */
export async function testDeviceConnectivity(ip: string, mac?: string): Promise<ConnectivityResult> {
  if (!isValidIPv4(ip)) {
    return { online: false, method: 'none', detail: 'Invalid or missing IP address' };
  }

  // 1. Check TCP ports commonly open or responding on LAN devices:
  // 445 = Windows SMB / File Sharing (almost all Windows PCs)
  // 3389 = Remote Desktop
  // 22 = SSH (Linux / Pi)
  // 80 = Web
  // 8080 = Dev/Alt Web
  const candidatePorts = [445, 3389, 22, 80, 8080];
  for (const port of candidatePorts) {
    const tcpResult = await checkTcp(ip, port, 600);
    if (tcpResult.online) {
      return {
        online: true,
        latencyMs: tcpResult.latencyMs,
        method: 'tcp',
        detail: `TCP port ${port} responded (${tcpResult.status})`,
      };
    }
  }

  // 2. Try ICMP Ping
  const pingResult = await checkPing(ip, 1);
  if (pingResult.online) {
    return {
      online: true,
      latencyMs: pingResult.latencyMs,
      method: 'icmp',
      detail: 'ICMP echo reply received',
    };
  }

  // 3. Check ARP table
  if (checkArpTable(ip, mac)) {
    return {
      online: true,
      latencyMs: 1,
      method: 'arp',
      detail: 'Device present in local ARP table',
    };
  }

  return {
    online: false,
    method: 'none',
    detail: 'No response to TCP probes, ICMP ping, or ARP lookup',
  };
}
