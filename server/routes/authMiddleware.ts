import { Request, Response, NextFunction } from 'express';
import { verifyToken, isSetupComplete } from '../services/authService.js';

export interface AuthenticatedRequest extends Request {
  user?: { id: number; username: string };
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  // If setup is not completed yet, inform client
  if (!isSetupComplete()) {
    res.status(403).json({ error: 'SETUP_REQUIRED', message: 'Application initial setup is required.' });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required' });
    return;
  }

  const token = authHeader.substring(7).trim();
  const user = verifyToken(token);

  if (!user) {
    res.status(401).json({ error: 'INVALID_TOKEN', message: 'Invalid or expired session token' });
    return;
  }

  req.user = user;
  next();
}
