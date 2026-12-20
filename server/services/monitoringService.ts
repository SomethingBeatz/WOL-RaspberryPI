import { Device, WakeProgressState } from '../../src/types/index.js';
import { sendMagicPacket } from './wolService.js';
import { testDeviceConnectivity, resolveIpFromMac } from './networkService.js';
import { updateDeviceStatus, getDeviceById, updateDevice } from './deviceService.js';
import { addWakeEvent } from './historyService.js';
import { getAllSettings } from './settingsService.js';

interface ActiveMonitor {
  state: WakeProgressState;
  timer: NodeJS.Timeout | null;
  timeoutTimer: NodeJS.Timeout | null;
}

const activeMonitors = new Map<number, ActiveMonitor>();

export function getActiveWakeState(deviceId: number): WakeProgressState | null {
  const monitor = activeMonitors.get(deviceId);
  if (!monitor) return null;

  // Calculate live elapsed seconds
  if (monitor.state.status === 'WAKING') {
    monitor.state.elapsedSeconds = Math.round((Date.now() - monitor.state.startTime) / 1000);
  }
  return monitor.state;
}

export function getAllActiveWakeStates(): Record<number, WakeProgressState> {
  const states: Record<number, WakeProgressState> = {};
  for (const [id, monitor] of activeMonitors.entries()) {
    if (monitor.state.status === 'WAKING') {
      monitor.state.elapsedSeconds = Math.round((Date.now() - monitor.state.startTime) / 1000);
    }
    states[id] = monitor.state;
  }
  return states;
}

/**
 * Initiates the Wake-on-LAN sequence and polls the target device until it responds or times out.
 */
export async function triggerWakeSequence(device: Device, sourceIp = '127.0.0.1'): Promise<{
  packetSent: boolean;
  message: string;
  error?: string;
}> {
  // Clear any existing monitor for this device
  if (activeMonitors.has(device.id)) {
    const existing = activeMonitors.get(device.id)!;
    if (existing.timer) clearInterval(existing.timer);
    if (existing.timeoutTimer) clearTimeout(existing.timeoutTimer);
    activeMonitors.delete(device.id);
  }

  const settings = getAllSettings();
  const broadcastAddr = device.broadcast_address || settings.broadcast_address || '255.255.255.255';
  const port = device.wol_port || settings.default_wol_port || 9;

  // 1. Send the UDP Magic Packet
  const wolResult = await sendMagicPacket({
    macAddress: device.mac_address,
    broadcastAddress: broadcastAddr,
    port,
  });

  if (!wolResult.success) {
    addWakeEvent(device.id, device.name, 'FAILED', null, sourceIp, wolResult.error || 'Failed to send UDP packet');
    return {
      packetSent: false,
      message: `Failed to transmit magic packet: ${wolResult.error}`,
      error: wolResult.error,
    };
  }

  // Update status to WAKING
  updateDeviceStatus(device.id, 'WAKING');

  const startTime = Date.now();
  const monitorState: WakeProgressState = {
    deviceId: device.id,
    deviceName: device.name,
    startTime,
    elapsedSeconds: 0,
    status: 'WAKING',
    message: 'Magic packet sent. Awaiting device boot...',
  };

  // If device has no IP, attempt immediate MAC resolution from ARP cache
  let currentIp = device.ip_address?.trim() || '';
  if (!currentIp) {
    const autoResolved = await resolveIpFromMac(device.mac_address, broadcastAddr);
    if (autoResolved) {
      currentIp = autoResolved;
      updateDevice(device.id, { ip_address: autoResolved });
    }
  }

  const pollingIntervalMs = Math.max(1, settings.polling_interval_sec) * 1000;
  const timeoutMs = Math.max(10, settings.online_timeout_sec) * 1000;

  const monitorObj: ActiveMonitor = {
    state: monitorState,
    timer: null,
    timeoutTimer: null,
  };
  activeMonitors.set(device.id, monitorObj);

  // Periodic polling function with dynamic IP resolution
  const checkReachability = async () => {
    const elapsedMs = Date.now() - startTime;
    const elapsedSec = Math.round(elapsedMs / 1000);
    monitorObj.state.elapsedSeconds = elapsedSec;

    // If IP is missing or unverified, probe ARP table by MAC
    if (!currentIp) {
      const discovered = await resolveIpFromMac(device.mac_address, broadcastAddr);
      if (discovered) {
        currentIp = discovered;
        updateDevice(device.id, { ip_address: discovered });
      }
    }

    // Test connectivity
    const probe = currentIp 
      ? await testDeviceConnectivity(currentIp, device.mac_address)
      : { online: false, method: 'none' as const, detail: 'Waiting for dynamic IP assignment via DHCP...' };

    // If probing current IP failed, check if DHCP gave it a different IP
    if (!probe.online && device.mac_address) {
      const refreshedIp = await resolveIpFromMac(device.mac_address, broadcastAddr);
      if (refreshedIp && refreshedIp !== currentIp) {
        currentIp = refreshedIp;
        updateDevice(device.id, { ip_address: refreshedIp });
        const retryProbe = await testDeviceConnectivity(currentIp, device.mac_address);
        if (retryProbe.online) {
          probe.online = true;
          probe.latencyMs = retryProbe.latencyMs;
          probe.method = retryProbe.method;
          probe.detail = `Detected on new dynamic IP ${refreshedIp} (${retryProbe.detail})`;
        }
      }
    }

    if (probe.online) {
      // Clean up timers
      if (monitorObj.timer) clearInterval(monitorObj.timer);
      if (monitorObj.timeoutTimer) clearTimeout(monitorObj.timeoutTimer);

      const nowIso = new Date().toISOString();
      updateDeviceStatus(device.id, 'ONLINE', nowIso);

      monitorObj.state.status = 'ONLINE';
      monitorObj.state.bootDetectedSeconds = elapsedSec;
      monitorObj.state.message = `Boot detected after ${elapsedSec}s (${probe.detail})`;

      addWakeEvent(
        device.id,
        device.name,
        'SUCCESS',
        elapsedMs,
        sourceIp,
        `Boot detected after ${elapsedSec}s on ${currentIp || 'LAN'} via ${probe.method.toUpperCase()}`
      );

      // Keep success state available in memory for 15 seconds, then remove
      setTimeout(() => {
        activeMonitors.delete(device.id);
      }, 15000);
    }
  };

  // Run first check after a brief initial delay
  setTimeout(checkReachability, 1500);

  // Interval timer
  monitorObj.timer = setInterval(checkReachability, pollingIntervalMs);

  // Overall timeout timer
  monitorObj.timeoutTimer = setTimeout(() => {
    if (monitorObj.timer) clearInterval(monitorObj.timer);

    const elapsedSec = Math.round((Date.now() - startTime) / 1000);
    monitorObj.state.status = 'TIMEOUT';
    monitorObj.state.message = `No response detected within ${elapsedSec}s`;

    // Revert status to OFFLINE
    updateDeviceStatus(device.id, 'OFFLINE');

    addWakeEvent(
      device.id,
      device.name,
      'TIMEOUT',
      null,
      sourceIp,
      `Device did not respond to probes within ${settings.online_timeout_sec}s timeout`
    );

    // Keep timeout state visible for 15s
    setTimeout(() => {
      activeMonitors.delete(device.id);
    }, 15000);
  }, timeoutMs);

  return {
    packetSent: true,
    message: `Magic packet transmitted to ${device.mac_address} (${broadcastAddr}:${port}). Actively monitoring boot...`,
  };
}

/**
 * Background routine to periodically refresh statuses of configured devices.
 *
 * ONLINE / UNKNOWN devices are probed every scan (30s).
 * OFFLINE devices are first checked passively via the ARP table. Because the Pi
 * rarely talks to a machine that was switched on by hand, its ARP entry often
 * never appears - so OFFLINE devices with a known IP also get a direct probe on
 * a slower cadence (OFFLINE_PROBE_INTERVAL_SEC, default 120s, 0 = passive only).
 * Without this, a device powered on outside the app could show OFFLINE forever.
 */
const SCAN_INTERVAL_MS = 30_000;
const OFFLINE_PROBE_INTERVAL_MS = (() => {
  const raw = Number(process.env.OFFLINE_PROBE_INTERVAL_SEC ?? 120);
  return Number.isFinite(raw) && raw >= 0 ? raw * 1000 : 120_000;
})();

let backgroundScannerRunning = false;
let scanInProgress = false;
let lastOfflineProbeAt = 0;

async function refreshDevice(dev: Device, probeOffline: boolean): Promise<void> {
  // Skip devices that are mid-wake: the wake monitor owns their status
  if (activeMonitors.get(dev.id)?.state.status === 'WAKING') return;
  if (!dev.enabled) return;

  if (dev.status === 'OFFLINE') {
    // 1. Passive: has the device shown up in the ARP table? (no packets sent to it)
    const detectedIp = await resolveIpFromMac(dev.mac_address);
    // 2. Active (slow cadence): probe its last known IP directly
    const candidateIp = detectedIp || (probeOffline ? dev.ip_address?.trim() : '');
    if (!candidateIp) return;

    const res = await testDeviceConnectivity(candidateIp, dev.mac_address);
    if (res.online) {
      if (candidateIp !== dev.ip_address) {
        updateDevice(dev.id, { ip_address: candidateIp });
      }
      updateDeviceStatus(dev.id, 'ONLINE', new Date().toISOString());
    }
    return;
  }

  // ONLINE or UNKNOWN: check it is still up
  const targetIp = dev.ip_address || (await resolveIpFromMac(dev.mac_address));
  if (!targetIp) return;
  const res = await testDeviceConnectivity(targetIp, dev.mac_address);
  if (res.online) {
    updateDeviceStatus(dev.id, 'ONLINE', new Date().toISOString());
  } else {
    updateDeviceStatus(dev.id, 'OFFLINE');
  }
}

export function startBackgroundScanner() {
  if (backgroundScannerRunning) return;
  backgroundScannerRunning = true;

  const runScan = async () => {
    // A slow scan (several offline devices x TCP timeouts) must not overlap the next one
    if (scanInProgress) return;
    scanInProgress = true;
    try {
      const { getAllDevices } = await import('./deviceService.js');
      const devices = getAllDevices();

      const now = Date.now();
      const probeOffline = OFFLINE_PROBE_INTERVAL_MS > 0 && now - lastOfflineProbeAt >= OFFLINE_PROBE_INTERVAL_MS;
      if (probeOffline) lastOfflineProbeAt = now;

      // Probe devices in parallel - each check is network I/O, not CPU
      const results = await Promise.allSettled(devices.map((dev) => refreshDevice(dev, probeOffline)));
      for (const r of results) {
        if (r.status === 'rejected') console.warn('[WoL Manager] Status check failed:', r.reason);
      }
    } catch (err) {
      console.warn('[WoL Manager] Background scan error:', err);
    } finally {
      scanInProgress = false;
    }
  };

  // Run initial scan after 3s, then every 30s
  setTimeout(runScan, 3000);
  setInterval(runScan, SCAN_INTERVAL_MS);
}
