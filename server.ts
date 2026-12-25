import cookieParser from 'cookie-parser';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { env } from './backend/config/env.ts';
import { handleDiscordCallback } from './backend/controllers/panelController.ts';
import { apiRouter } from './backend/routes/api.ts';

async function bootstrap() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));
  app.use(cookieParser());

  // Basic security headers (no X-Frame-Options to remain compatible with preview iframe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'arixa-vps-panel', timestamp: new Date().toISOString() });
  });

  // Discord OAuth2 callback routes (register both with and without trailing slash)
  app.get(['/auth/callback', '/auth/callback/'], handleDiscordCallback);

  app.use('/api', apiRouter);

  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const shouldServeStatic = env.nodeEnv === 'production' && fs.existsSync(distIndex);

  if (shouldServeStatic) {
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(distIndex);
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(env.port, env.panelHost, () => {
    const visibility =
      env.panelHost === '127.0.0.1' || env.panelHost === 'localhost'
        ? 'private loopback behind Nginx'
        : 'container/preview reachable';
    console.log(
      `ARIXA VPS HOSTING panel running on http://${env.panelHost}:${env.port} (${visibility})`
    );
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start ARIXA VPS HOSTING server:', err);
  process.exit(1);
});
