import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { VaultIndexer } from './vault/VaultIndexer.js';
import { createApiRouter } from './routes/api.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// server/src -> repo root (or server/dist -> repo root)
const REPO_ROOT = path.resolve(__dirname, '..', '..');

const PORT = Number(process.env.PORT ?? 3333);
const VAULT_DIR = process.env.VAULT_DIR ?? path.join(REPO_ROOT, 'vault');
const EXAMPLE_DIR = path.join(REPO_ROOT, 'vault-exemplo');
const CLIENT_DIST = path.join(REPO_ROOT, 'client', 'dist');

async function main() {
  const indexer = new VaultIndexer(VAULT_DIR, EXAMPLE_DIR);
  await indexer.init();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', vaultDir: indexer.vaultDir });
  });

  app.use('/api', createApiRouter(indexer));

  // Serve compiled frontend static assets in single-server mode
  if (fs.existsSync(CLIENT_DIST)) {
    app.use(express.static(CLIENT_DIST));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(CLIENT_DIST, 'index.html'));
    });
  }

  const server = app.listen(PORT, () => {
    console.log(`[Tomo dos Universos] Servidor rodando em http://localhost:${PORT}`);
    console.log(`[Tomo dos Universos] Vault: ${indexer.vaultDir}`);
  });

  const shutdown = async () => {
    await indexer.close();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((err) => {
  console.error('[Tomo dos Universos] Erro fatal ao iniciar:', err);
  process.exit(1);
});
