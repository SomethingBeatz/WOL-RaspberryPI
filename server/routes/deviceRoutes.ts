import { Router, Response } from 'express';
import {
  getAllDevices,
  getDeviceById,
  createDevice,
  updateDevice,
  deleteDevice,
  updateDeviceStatus,
} from '../services/deviceService.js';
import {
  triggerWakeSequence,
  getActiveWakeState,
  getAllActiveWakeStates,
} from '../services/monitoringService.js';
import { testDeviceConnectivity, resolveIpFromMac, scanLocalNetwork } from '../services/networkService.js';
import { requireAuth, AuthenticatedRequest } from './authMiddleware.js';

export const deviceRouter = Router();

// All device routes require authentication
deviceRouter.use(requireAuth);

// List all devices
deviceRouter.get('/', (req: AuthenticatedRequest, res: Response) => {
  try {
    const devices = getAllDevices();
    const activeWakes = getAllActiveWakeStates();

    // Augment devices with active waking state
    const augmented = devices.map((d) => {
      const activeState = activeWakes[d.id];
      if (activeState && activeState.status === 'WAKING') {
        return { ...d, status: 'WAKING', wakeProgress: activeState };
      }
      return d;
    });

    res.json(augmented);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to retrieve devices' });
  }
});

// Get active wake sessions
deviceRouter.get('/active-wakes', (req: AuthenticatedRequest, res: Response) => {
  const activeWakes = getAllActiveWakeStates();
  res.json(activeWakes);
});

// Auto-discover dynamic IP address by MAC address from ARP cache
deviceRouter.get('/discover-ip', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const mac = req.query.mac as string;
    if (!mac) {
      return res.status(400).json({ error: 'Missing mac query parameter' });
    }
    const ip = await resolveIpFromMac(mac);
    res.json({ mac, ip, found: !!ip });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to resolve IP from MAC' });
  }
});

// Scan local network for active devices and their dynamic IPs / MACs
deviceRouter.get('/scan-network', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const devices = await scanLocalNetwork();
    res.json(devices);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to scan local network' });
  }
});

// Get single device
deviceRouter.get('/:id', (req: AuthenticatedRequest, res: Response) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    return res.status(400).json({ error: 'Invalid device ID' });
  }

  const device = getDeviceById(id);
  if (!device) {
    return res.status(404).json({ error: 'Device not found' });
  }

  const wakeProgress = getActiveWakeState(id);
  res.json({ ...device, wakeProgress });
});

// Create new device
deviceRouter.post('/', (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      name,
      mac_address,
      ip_address,
      description,
      device_type,
      broadcast_address,
      wol_port,
      enabled,
    } = req.body;

    const device = createDevice({
      name,
      mac_address,
      ip_address,
      description,
      device_type,
      broadcast_address,
      wol_port,
      enabled,
    });

    res.status(201).json(device);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create device' });
  }
});

// Update device
deviceRouter.put('/:id', (req: AuthenticatedRequest, res: Response) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    return res.status(400).json({ error: 'Invalid device ID' });
  }

  try {
    const updated = updateDevice(id, req.body);
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update device' });
  }
});

// Delete device
deviceRouter.delete('/:id', (req: AuthenticatedRequest, res: Response) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    return res.status(400).json({ error: 'Invalid device ID' });
  }

  const success = deleteDevice(id);
  if (!success) {
    return res.status(404).json({ error: 'Device not found' });
  }

  res.json({ success: true, message: 'Device deleted' });
});

// Trigger Wake-on-LAN
deviceRouter.post('/:id/wake', async (req: AuthenticatedRequest, res: Response) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    return res.status(400).json({ error: 'Invalid device ID' });
  }

  const device = getDeviceById(id);
  if (!device) {
    return res.status(404).json({ error: 'Device not found' });
  }

  const sourceIp = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';

  try {
    const result = await triggerWakeSequence(device, sourceIp);
    const activeState = getActiveWakeState(id);

    res.json({
      success: result.packetSent,
      message: result.message,
      wakeProgress: activeState,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Wake-on-LAN dispatch failed' });
  }
});

// Test immediate connectivity for a device
deviceRouter.post('/:id/test', async (req: AuthenticatedRequest, res: Response) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    return res.status(400).json({ error: 'Invalid device ID' });
  }

  const device = getDeviceById(id);
  if (!device) {
    return res.status(404).json({ error: 'Device not found' });
  }

  if (!device.ip_address) {
    return res.json({
      online: false,
      detail: 'No IP address configured for this device',
      status: 'UNKNOWN',
    });
  }

  const probe = await testDeviceConnectivity(device.ip_address, device.mac_address);
  const newStatus = probe.online ? 'ONLINE' : 'OFFLINE';
  const nowIso = probe.online ? new Date().toISOString() : undefined;

  updateDeviceStatus(device.id, newStatus, nowIso);

  res.json({
    online: probe.online,
    latencyMs: probe.latencyMs,
    method: probe.method,
    detail: probe.detail,
    status: newStatus,
  });
});

// Wake all enabled devices
deviceRouter.post('/wake-all', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const devices = getAllDevices().filter((d) => d.enabled);
    const sourceIp = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';

    const results = [];
    for (const dev of devices) {
      const resData = await triggerWakeSequence(dev, sourceIp);
      results.push({ id: dev.id, name: dev.name, ...resData });
    }

    res.json({
      success: true,
      wokenCount: results.filter((r) => r.packetSent).length,
      results,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to wake all devices' });
  }
});
