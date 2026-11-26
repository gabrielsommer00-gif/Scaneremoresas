import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import {
  handleHealth,
  handleScanArchitect,
  handleScanResearch,
  handleScanSupplement,
} from './server/handlers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

export async function createApp(options?: { withVite?: boolean }) {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (req: Request, res: Response) => {
    void handleHealth(req, res);
  });

  app.post('/api/scan/research', (req: Request, res: Response) => {
    void handleScanResearch(req, res);
  });

  app.post('/api/scan/supplement', (req: Request, res: Response) => {
    void handleScanSupplement(req, res);
  });

  app.post('/api/scan/architect', (req: Request, res: Response) => {
    void handleScanArchitect(req, res);
  });

  const useVite = options?.withVite ?? process.env.NODE_ENV !== 'production';
  if (useVite) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === __filename;

if (isMainEntry && !process.env.VERCEL && process.env.NODE_ENV !== 'test') {
  createApp().then((app) => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`VIRA SCANNER 3D server running on http://0.0.0.0:${PORT}`);
    });
  });
}
