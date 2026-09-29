import { Router, Request, Response } from 'express';
import {
  isSetupComplete,
  setupInitialAdmin,
  login,
  getUserById,
  changePassword,
  checkRateLimit,
  resetRateLimit,
} from '../services/authService.js';
import { requireAuth, AuthenticatedRequest } from './authMiddleware.js';

export const authRouter = Router();

// Check if setup is needed
authRouter.get('/status', (req: Request, res: Response) => {
  const setupDone = isSetupComplete();
  res.json({
    setupRequired: !setupDone,
    authRequired: true,
  });
});

// Setup initial admin account
authRouter.post('/setup', (req: Request, res: Response) => {
  try {
    const { username, password } = req.body;
    if (isSetupComplete()) {
      return res.status(400).json({ error: 'Setup has already been completed.' });
    }

    const user = setupInitialAdmin(username, password);
    const { token } = login(username, password);

    res.json({
      success: true,
      message: 'Admin account created successfully',
      user,
      token,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Setup failed' });
  }
});

// User login
authRouter.post('/login', (req: Request, res: Response) => {
  const clientIp = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';

  if (!checkRateLimit(clientIp)) {
    return res.status(429).json({
      error: 'Too many failed login attempts. Please wait 15 minutes before trying again.',
    });
  }

  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const { user, token } = login(username, password);
    resetRateLimit(clientIp);

    res.json({
      success: true,
      user,
      token,
    });
  } catch (err: any) {
    res.status(401).json({ error: err.message || 'Authentication failed' });
  }
});

// Get current authenticated user
authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const user = getUserById(req.user.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  res.json({ user });
});

// Change user password
authRouter.post('/change-password', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current and new passwords are required' });
    }

    changePassword(req.user!.id, currentPassword, newPassword);
    res.json({ success: true, message: 'Password changed successfully' });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Password update failed' });
  }
});
