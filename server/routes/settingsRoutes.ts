import { Router, Response } from 'express';
import { getAllSettings, updateSettings } from '../services/settingsService.js';
import { requireAuth, AuthenticatedRequest } from './authMiddleware.js';

export const settingsRouter = Router();

settingsRouter.use(requireAuth);

// Get current settings
settingsRouter.get('/', (req: AuthenticatedRequest, res: Response) => {
  try {
    const settings = getAllSettings();
    res.json(settings);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch settings' });
  }
});

// Update settings
settingsRouter.put('/', (req: AuthenticatedRequest, res: Response) => {
  try {
    const updated = updateSettings(req.body);
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update settings' });
  }
});
