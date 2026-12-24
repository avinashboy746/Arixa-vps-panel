import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { env } from './backend/config/env.ts';
import { apiRouter } from './backend/routes/api.ts';

async function bootstrap() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));

  // Basic security headers (no X-Frame-Options to remain compatible with preview iframe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'arixa-vps-panel', timestamp: new Date().toISOString() });
  });

  app.use('/api', apiRouter);

  const distDir = path.resolve(process.cwd(), 'dist');

  if (env.nodeEnv !== 'production' && !fs.existsSync(path.join(distDir, 'index.html'))) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (env.nodeEnv === 'development') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(env.port, '0.0.0.0', () => {
    console.log(`ARIXA VPS HOSTING panel running on http://0.0.0.0:${env.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start ARIXA VPS HOSTING server:', err);
  process.exit(1);
});
