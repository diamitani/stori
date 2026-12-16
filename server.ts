/**
 * Local / container entry point. On Vercel, api/index.ts serves the same app.
 *   npm run dev   → API + Vite dev server with hot reload on http://localhost:3000
 *   npm start     → API + built frontend from dist/ (run `npm run build` first)
 */
import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { createApp } from './server/app.ts';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = createApp();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Stori server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
