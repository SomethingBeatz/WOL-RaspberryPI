import { Router, Request, Response } from 'express';
import os from 'node:os';
import fs from 'node:fs';
import { getAvailableNetworkInterfaces } from '../services/networkService.js';
import { getDatabasePath } from '../db/database.js';
import { requireAuth } from './authMiddleware.js';
import { getSystemMetrics } from '../services/systemService.js';

export const systemRouter = Router();

// System health & telemetry metrics (open for healthchecks and live UI telemetry)
systemRouter.get('/health', (req: Request, res: Response) => {
  try {
    const metrics = getSystemMetrics();
    res.json(metrics);
  } catch (err: any) {
    res.status(500).json({ status: 'error', error: err.message || 'Failed to inspect system' });
  }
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
