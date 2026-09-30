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
 * Background routine to periodically refresh statuses of configured devices
 */
let backgroundScannerRunning = false;

export function startBackgroundScanner() {
  if (backgroundScannerRunning) return;
  backgroundScannerRunning = true;

  const runScan = async () => {
    try {
      const { getAllDevices } = await import('./deviceService.js');
      const devices = getAllDevices();
      for (const dev of devices) {
        // Skip scanning if currently in active waking sequence
        if (activeMonitors.has(dev.id) && activeMonitors.get(dev.id)?.state.status === 'WAKING') {
          continue;
        }

        if (dev.enabled) {
          // If the device is currently OFFLINE, avoid active pinging so the sleeping NIC is never disturbed.
          // Instead, check passive Linux ARP table first (0 packets sent across network).
          if (dev.status === 'OFFLINE') {
            const detectedIp = await resolveIpFromMac(dev.mac_address);
            if (detectedIp) {
              // Device has spoken on the network! Verify connectivity
              const res = await testDeviceConnectivity(detectedIp, dev.mac_address);
              if (res.online) {
                if (detectedIp !== dev.ip_address) {
                  updateDevice(dev.id, { ip_address: detectedIp });
                }
                updateDeviceStatus(dev.id, 'ONLINE', new Date().toISOString());
              }
            }
            continue;
          }

          // If the device is ONLINE or UNKNOWN, check if it is still active
          const targetIp = dev.ip_address || (await resolveIpFromMac(dev.mac_address));
          if (targetIp) {
            const res = await testDeviceConnectivity(targetIp, dev.mac_address);
            if (res.online) {
              updateDeviceStatus(dev.id, 'ONLINE', new Date().toISOString());
            } else {
              // Switched off or went to sleep
              updateDeviceStatus(dev.id, 'OFFLINE');
            }
          }
        }
      }
    } catch {
      // Ignore background scan error
    }
  };

  // Run initial scan after 3s, then every 30s
  setTimeout(runScan, 3000);
  setInterval(runScan, 30000);
}
