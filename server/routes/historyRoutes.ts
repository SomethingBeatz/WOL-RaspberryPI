import { Router, Response } from 'express';
import { getWakeEvents, clearWakeEvents } from '../services/historyService.js';
import { requireAuth, AuthenticatedRequest } from './authMiddleware.js';

export const historyRouter = Router();

historyRouter.use(requireAuth);

// Get wake history
historyRouter.get('/', (req: AuthenticatedRequest, res: Response) => {
  try {
    const limit = Math.min(200, parseInt(req.query.limit as string, 10) || 100);
    const events = getWakeEvents(limit);
    res.json(events);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch wake history' });
  }
});

// Clear wake history
historyRouter.delete('/', (req: AuthenticatedRequest, res: Response) => {
  try {
    clearWakeEvents();
    res.json({ success: true, message: 'Wake history cleared successfully' });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to clear wake history' });
  }
});
