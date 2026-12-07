import { Router, Request, Response } from 'express';
import { VaultIndexer } from '../vault/VaultIndexer.js';
import { NOTE_TEMPLATES, getTemplateById } from '../templates.js';

export function createApiRouter(indexer: VaultIndexer): Router {
  const router = Router();

  // SSE stream for live filesystem updates from chokidar
  router.get('/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const onChange = (payload: unknown) => {
      res.write(`event: vault-change\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    const heartbeat = setInterval(() => {
      res.write(': ping\n\n');
    }, 25000);

    indexer.on('vault:change', onChange);

    req.on('close', () => {
      clearInterval(heartbeat);
      indexer.off('vault:change', onChange);
    });
  });

  // Templates
  router.get('/templates', (_req: Request, res: Response) => {
    res.json(
      NOTE_TEMPLATES.map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description,
        defaultFolder: t.defaultFolder,
      })),
    );
  });

  // Universes
  router.get('/universes', async (_req: Request, res: Response) => {
    try {
      const universes = await indexer.listUniverses();
      res.json(universes);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  router.post('/universes', async (req: Request, res: Response) => {
    try {
      const { name } = req.body as { name?: string };
      if (!name || !name.trim()) {
        res.status(400).json({ error: 'Nome do universo é obrigatório.' });
        return;
      }
      const created = await indexer.createUniverse(name.trim());
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Global search
  router.get('/search', (req: Request, res: Response) => {
    const q = String(req.query.q ?? '');
    const universe = req.query.universe ? String(req.query.universe) : undefined;
    const results = indexer.search(q, universe);
    res.json(results);
  });

  // File tree for a universe
  router.get('/universes/:universe/tree', async (req: Request, res: Response) => {
    try {
      const universe = String(req.params.universe);
      const tree = await indexer.getTree(universe);
      res.json(tree);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Flat list of notes in universe (for [[ autocomplete)
  router.get('/universes/:universe/notes', (req: Request, res: Response) => {
    const universe = String(req.params.universe);
    res.json(indexer.getUniverseNotes(universe));
  });

  // Graph data for universe
  router.get('/universes/:universe/graph', (req: Request, res: Response) => {
    const universe = String(req.params.universe);
    res.json(indexer.getGraph(universe));
  });

  // Read note
  router.get('/universes/:universe/file', async (req: Request, res: Response) => {
    try {
      const universe = String(req.params.universe);
      const relPath = String(req.query.path ?? '');
      if (!relPath) {
        res.status(400).json({ error: 'Parâmetro path é obrigatório.' });
        return;
      }
      const note = await indexer.readNote(universe, relPath);
      res.json(note);
    } catch (err) {
      res.status(404).json({ error: (err as Error).message });
    }
  });

  // Save or create note
  router.put('/universes/:universe/file', async (req: Request, res: Response) => {
    try {
      const universe = String(req.params.universe);
      const { path: relPath, content, templateId, title } = req.body as {
        path?: string;
        content?: string;
        templateId?: string;
        title?: string;
      };
      if (!relPath) {
        res.status(400).json({ error: 'Campo path é obrigatório.' });
        return;
      }
      let finalContent = content;
      if (finalContent === undefined) {
        const tpl = getTemplateById(templateId);
        const noteTitle = title ?? relPath.split('/').pop()?.replace(/\.md$/i, '') ?? 'Nova Nota';
        finalContent = tpl.content(noteTitle);
      }
      const note = await indexer.writeNote(universe, relPath, finalContent);
      res.json(note);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Resolve wikilink (and optionally create if missing)
  router.post('/universes/:universe/resolve-link', async (req: Request, res: Response) => {
    try {
      const universe = String(req.params.universe);
      const { target, createIfMissing = true } = req.body as {
        target?: string;
        createIfMissing?: boolean;
      };
      if (!target || !target.trim()) {
        res.status(400).json({ error: 'Alvo do link é obrigatório.' });
        return;
      }
      const cleanTarget = target.trim();
      const existing = indexer.resolveNoteByTitle(universe, cleanTarget);
      if (existing) {
        res.json({ path: existing.path, created: false });
        return;
      }
      if (!createIfMissing) {
        res.status(404).json({ error: 'Nota não encontrada.' });
        return;
      }
      const newPath = cleanTarget.endsWith('.md') ? cleanTarget : `${cleanTarget}.md`;
      const noteTitle = cleanTarget.split('/').pop()?.replace(/\.md$/i, '') ?? cleanTarget;
      const created = await indexer.writeNote(universe, newPath, `# ${noteTitle}\n\n`);
      res.status(201).json({ path: created.path, created: true });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Create folder
  router.post('/universes/:universe/folder', async (req: Request, res: Response) => {
    try {
      const universe = String(req.params.universe);
      const { path: relPath } = req.body as { path?: string };
      if (!relPath) {
        res.status(400).json({ error: 'Caminho da pasta é obrigatório.' });
        return;
      }
      await indexer.createFolder(universe, relPath);
      res.status(201).json({ ok: true, path: relPath });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Rename or move file/folder
  router.post('/universes/:universe/rename', async (req: Request, res: Response) => {
    try {
      const universe = String(req.params.universe);
      const { fromPath, toPath } = req.body as { fromPath?: string; toPath?: string };
      if (!fromPath || !toPath) {
        res.status(400).json({ error: 'fromPath e toPath são obrigatórios.' });
        return;
      }
      await indexer.renameOrMove(universe, fromPath, toPath);
      res.json({ ok: true, fromPath, toPath });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Duplicate file
  router.post('/universes/:universe/duplicate', async (req: Request, res: Response) => {
    try {
      const universe = String(req.params.universe);
      const { path: relPath } = req.body as { path?: string };
      if (!relPath) {
        res.status(400).json({ error: 'Campo path é obrigatório.' });
        return;
      }
      const newPath = await indexer.duplicateFile(universe, relPath);
      res.status(201).json({ ok: true, path: newPath });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Delete file or folder
  router.delete('/universes/:universe/item', async (req: Request, res: Response) => {
    try {
      const universe = String(req.params.universe);
      const relPath = String(req.query.path ?? '');
      if (!relPath) {
        res.status(400).json({ error: 'Parâmetro path é obrigatório.' });
        return;
      }
      await indexer.deleteItem(universe, relPath);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Convert unlinked mention into [[wikilink]]
  router.post('/universes/:universe/link-mention', async (req: Request, res: Response) => {
    try {
      const universe = String(req.params.universe);
      const { sourcePath, targetTitle } = req.body as { sourcePath?: string; targetTitle?: string };
      if (!sourcePath || !targetTitle) {
        res.status(400).json({ error: 'sourcePath e targetTitle são obrigatórios.' });
        return;
      }
      const linked = await indexer.linkMention(universe, sourcePath, targetTitle);
      res.json({ ok: linked });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  return router;
}
