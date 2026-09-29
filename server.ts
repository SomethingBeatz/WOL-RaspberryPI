import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { initDatabase } from './server/db/database.js';
import { startBackgroundScanner } from './server/services/monitoringService.js';
import { authRouter } from './server/routes/authRoutes.js';
import { deviceRouter } from './server/routes/deviceRoutes.js';
import { historyRouter } from './server/routes/historyRoutes.js';
import { settingsRouter } from './server/routes/settingsRoutes.js';
import { systemRouter } from './server/routes/systemRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Security and utility headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// JSON body parser with size limit
app.use(express.json({ limit: '1mb' }));

// Initialize SQLite database and background tasks
initDatabase();
startBackgroundScanner();

// Mount REST API endpoints
app.use('/api/auth', authRouter);
app.use('/api/devices', deviceRouter);
app.use('/api/history', historyRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/system', systemRouter);

// Development vs Production serving
async function setupFrontend() {
  if (process.env.NODE_ENV !== 'production') {
    // In dev mode: mount Vite middlewares
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    console.log(`[WoL Manager] Running in development mode with Vite middleware`);
  } else {
    // In production mode: serve pre-built dist
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
    console.log(`[WoL Manager] Running in production mode serving ${distPath}`);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`===============================================`);
    console.log(`  Wake-on-LAN Manager`);
    console.log(`  Running on: http://0.0.0.0:${PORT}`);
    console.log(`  Ready for Raspberry Pi & Pi-hole deployment`);
    console.log(`===============================================`);
  });
}

setupFrontend().catch((err) => {
  console.error('[WoL Manager] Failed to start server:', err);
  process.exit(1);
});
