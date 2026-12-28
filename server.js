import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
const distDir = path.join(__dirname, 'dist');

app.get('/favicon.ico', (_req, res) => {
  res.status(204).end();
});

app.use(express.static(distDir, { maxAge: 0 }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', app: 'brick-duo-3d' });
});

app.get('*', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(port, host, () => {
  console.log(`Brick Duo 3D draait op http://localhost:${port}`);
});
