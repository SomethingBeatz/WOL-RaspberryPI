import { Router, Request, Response } from 'express';
import os from 'node:os';
import fs from 'node:fs';
import { getAvailableNetworkInterfaces } from '../services/networkService.js';
import { getDatabasePath } from '../db/database.js';
import { requireAuth } from './authMiddleware.js';

export const systemRouter = Router();

// System health (open for container healthchecks)
systemRouter.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    nodeVersion: process.version,
    arch: os.arch(),
    platform: os.platform(),
    hostname: os.hostname(),
    freeMemMb: Math.round(os.freemem() / 1024 / 1024),
    totalMemMb: Math.round(os.totalmem() / 1024 / 1024),
  });
});

// Network interfaces (requires auth)
systemRouter.get('/interfaces', requireAuth, (req: Request, res: Response) => {
  try {
    const interfaces = getAvailableNetworkInterfaces();
    res.json(interfaces);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to inspect network interfaces' });
  }
});

// Download database backup (requires auth)
systemRouter.get('/backup', requireAuth, (req: Request, res: Response) => {
  try {
    const dbPath = getDatabasePath();
    if (!fs.existsSync(dbPath)) {
      return res.status(404).json({ error: 'Database file not found' });
    }

    const dateStr = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `wol-manager-backup-${dateStr}.db`;

    res.setHeader('Content-Type', 'application/x-sqlite3');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    const fileStream = fs.createReadStream(dbPath);
    fileStream.pipe(res);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Backup export failed' });
  }
});
